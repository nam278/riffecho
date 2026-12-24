// @vitest-environment happy-dom
/** Copy buttons in the mobile Hỏi AI sheet. */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BtwSheet } from '@/screens/BtwSheet';

import { drag, parts, sizeSheet } from './support-sheet';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

async function render(onClose = vi.fn()) {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  const noop = () => {};
  await act(async () =>
    root!.render(
      createElement(BtwSheet, {
        conversation: {
          messages: [
            { id: 1, role: 'user', content: 'a question' },
            { id: 2, role: 'assistant', content: 'an answer\nsecond line' },
          ],
          status: 'idle',
          failure: null,
          draft: '',
          context: 'none',
          locked: true,
          practice: { video: true, start: () => {} },
        } as never,
        canRiff: true,
        canVideo: true,
        providerLabel: 'Gemini',
        triggerRef: { current: null },
        onClose,
        onDraftChange: noop,
        onContextChange: noop,
        onSend: noop,
        onStop: noop,
        onNewChat: noop,
      }),
    ),
  );
  return onClose;
}

const button = (name: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;

describe('BtwSheet copy buttons', () => {
  it('copies a message, with a 44pt target under each', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    await render();

    for (const name of ['Chép câu hỏi', 'Chép câu trả lời']) {
      expect(button(name).className).toContain('min-h-11');
      expect(button(name).className).toContain('min-w-11');
    }
    await act(async () => button('Chép câu trả lời').click());
    expect(writeText).toHaveBeenCalledWith('an answer\nsecond line');
  });

  it('is not a handle to drag the sheet shut', async () => {
    const onClose = await render();
    sizeSheet();

    await drag(button('Chép câu trả lời'), 300);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
    });

    expect(parts().panel.style.transform).toBe('');
    expect(onClose).not.toHaveBeenCalled();
  });
});
