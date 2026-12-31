// @vitest-environment happy-dom
/**
 * "Giải thích câu này" offer card (#236) layout/controls: the card must keep
 * its max-height so a long answer scrolls inside it instead of overflowing
 * and letting the page/panel scroll dismiss it, and the offer row pairs the
 * speaker with the explanation and lookup buttons.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { SentenceExplainCard } from '@/features/lookup/components/SentenceExplainCard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
let container: HTMLElement | null = null;

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
  }
  root = null;
  container?.remove();
  container = null;
});

async function renderCard(
  anchor: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    getRect?: () => {
      left: number;
      top: number;
      right: number;
      bottom: number;
    } | null;
  } = { left: 24, top: 20, right: 180, bottom: 40 },
) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(
      createElement(SentenceExplainCard, {
        sentence: 'Climate talks resume today in the capital.',
        anchor,
        onClose: () => undefined,
        onLookup: () => undefined,
        onExplain: async () => ({ status: 'done' as const, text: 'Nghĩa: …' }),
      }),
    );
  });
  return document.body.querySelector<HTMLElement>('[data-sentence-explain]')!;
}

describe('SentenceExplainCard', () => {
  it('keeps max-height on the card and scrolls the body internally', async () => {
    const card = await renderCard();

    expect(card.style.maxHeight).toBe('340px');
    const wrapper = card.parentElement!;
    expect(wrapper.style.maxHeight).toBe('');
    expect(wrapper.className).toContain('fixed');
    const scroller = card.querySelector<HTMLElement>('.overflow-y-auto')!;
    expect(scroller.className).toContain('overscroll-contain');
  });

  it('follows the live anchor rect when the page scrolls', async () => {
    let top = 20;
    const card = await renderCard({
      left: 24,
      top,
      right: 180,
      bottom: top + 20,
      getRect: () => ({ left: 24, top, right: 180, bottom: top + 20 }),
    });
    expect(parseFloat(card.parentElement!.style.top)).toBe(48);

    top = 100;
    await act(async () => {
      document.dispatchEvent(new Event('scroll'));
    });

    expect(parseFloat(card.parentElement!.style.top)).toBe(128);
    expect(document.body.querySelector('[data-sentence-explain]')).toBe(card);
  });

  it('offers a speaker for the selected sentence next to the close button', async () => {
    const card = await renderCard();
    const speaker = card.querySelector<HTMLButtonElement>(
      'button[aria-label="Nghe phát âm câu đã chọn"]',
    );
    const close = card.querySelector<HTMLButtonElement>(
      'button[aria-label="Đóng"]',
    );
    expect(speaker).not.toBeNull();
    expect(speaker?.parentElement?.parentElement).toBe(close?.parentElement);
  });

  it('puts Giải thích câu này and Tra từ cụm này on one balanced row', async () => {
    const card = await renderCard();
    const buttons = [...card.querySelectorAll('button')];
    const explain = buttons.find((button) =>
      button.textContent?.includes('Giải thích câu này'),
    );
    const lookup = buttons.find((button) =>
      button.textContent?.includes('Tra từ cụm này'),
    );
    expect(explain).toBeDefined();
    expect(lookup).toBeDefined();
    const row = explain?.parentElement;
    expect(row).toBe(lookup?.parentElement);
    expect(row?.className).toContain('grid-cols-2');
    expect(explain?.className).toContain('w-full');
    expect(lookup?.className).toContain('w-full');
  });
});
