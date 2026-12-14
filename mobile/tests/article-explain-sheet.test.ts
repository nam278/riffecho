// @vitest-environment happy-dom
/**
 * ArticleExplainSheet offer contract (#236 review): the secondary
 * "Tra từ cụm này" action exists only when the host can actually
 * open lookup. With lookup disabled the Player passes no `onLookup`,
 * so the button hides and the sheet can never dead-end (closing the
 * sheet with lookupOpen stuck true left the video paused and the
 * selection/tap effects unsubscribed).
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ArticleExplainSheet } from '@/screens/ArticleExplainSheet';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const SENTENCE = 'Climate talks resume today in the capital.';

const roots: Root[] = [];

async function renderSheet(overrides: {
  onLookup?: (sentence: string) => void;
  onExplain?: (
    signal?: AbortSignal,
  ) => Promise<{ status: 'done'; text: string }>;
}): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(ArticleExplainSheet, {
        sentence: SENTENCE,
        onClose: () => undefined,
        onExplain:
          overrides.onExplain ??
          (async () => ({
            status: 'done',
            text: 'Nghĩa: đàm phán khí hậu tiếp tục hôm nay ở thủ đô.',
          })),
        ...(overrides.onLookup !== undefined
          ? { onLookup: overrides.onLookup }
          : {}),
        triggerRef: { current: null },
      }),
    );
  });
  return container;
}

function buttonByText(
  container: HTMLElement,
  text: string,
): HTMLButtonElement | undefined {
  return [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent?.includes(text),
  );
}

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('ArticleExplainSheet offer actions', () => {
  it('shows "Tra từ cụm này" and calls the host handler', async () => {
    const onLookup = vi.fn();
    const container = await renderSheet({ onLookup });

    const lookupButton = buttonByText(container, 'Tra từ cụm này');
    expect(lookupButton).toBeDefined();
    await act(async () => {
      lookupButton?.click();
    });
    expect(onLookup).toHaveBeenCalledWith(SENTENCE);
  });

  it('hides "Tra từ cụm này" when lookup is unavailable on this surface', async () => {
    const container = await renderSheet({});

    expect(buttonByText(container, 'Tra từ cụm này')).toBeUndefined();
    expect(buttonByText(container, 'Giải thích câu này')).toBeDefined();
  });

  it('fires exactly one explanation request per tap', async () => {
    const onExplain = vi.fn(async () => ({
      status: 'done' as const,
      text: 'Nghĩa: đàm phán khí hậu tiếp tục hôm nay ở thủ đô.',
    }));
    const container = await renderSheet({ onExplain });

    const explainButton = buttonByText(container, 'Giải thích câu này');
    expect(explainButton).toBeDefined();
    await act(async () => {
      explainButton?.click();
    });
    for (let i = 0; i < 20; i += 1) {
      if (container.textContent?.includes('Nghĩa: đàm phán')) break;
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
    }

    expect(onExplain).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Nghĩa: đàm phán');
  });
});
