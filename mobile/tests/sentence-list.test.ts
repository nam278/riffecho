// @vitest-environment happy-dom
/**
 * SentenceList rows (#210): row text is inert — clicking it never plays;
 * only the per-row Phát button calls onPlay. Concealed (Nghe chép) rows
 * keep the button too while rendering no English text.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SentenceList } from '@/screens/SentenceList';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];
const segments = [
  { id: 's1', startMs: 0, endMs: 4000, text: 'first hidden sentence' },
  { id: 's2', startMs: 4000, endMs: 9000, text: 'second secret sentence' },
];

async function renderList(concealed: boolean, onPlay: (i: number) => void) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(SentenceList, {
        concealed,
        currentIndex: 0,
        onPlay,
        segments,
      }),
    );
  });
  return container;
}

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('SentenceList Phát button (#210)', () => {
  it('row text click does not play; the Phát button plays its row', async () => {
    const onPlay = vi.fn();
    const container = await renderList(false, onPlay);
    const rowText = [...container.querySelectorAll('span')].find((n) =>
      n.textContent?.includes('second secret sentence'),
    );
    expect(rowText).not.toBeUndefined();
    await act(async () => {
      rowText?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onPlay).not.toHaveBeenCalled();
    const button = container.querySelector<HTMLButtonElement>(
      '[aria-label="Phát câu 2"]',
    );
    expect(button).not.toBeNull();
    expect(button?.className).toContain('size-11');
    // No square frame around the circle (`.btn-press` draws one per skin);
    // focus and press stay visible without it.
    expect(button?.className).not.toContain('btn-press');
    expect(button?.className).toContain('focus-visible:outline-3');
    expect(button?.querySelector('span')?.className).toContain(
      'group-active:bg-muted',
    );
    await act(async () => {
      button?.click();
    });
    expect(onPlay).toHaveBeenCalledWith(1);
  });

  it('concealed rows render no sentence text but keep the Phát button', async () => {
    const onPlay = vi.fn();
    const container = await renderList(true, onPlay);
    expect(container.textContent).not.toContain('first hidden sentence');
    const button = container.querySelector<HTMLButtonElement>(
      '[aria-label="Phát câu 1"]',
    );
    expect(button).not.toBeNull();
    await act(async () => {
      button?.click();
    });
    expect(onPlay).toHaveBeenCalledWith(0);
  });
});
