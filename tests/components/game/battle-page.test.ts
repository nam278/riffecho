// @vitest-environment happy-dom
/**
 * The full-screen page a fallen boss leaves (ticket H2 rulings D3, R1, R2):
 * it takes the focus, a stray tap does not close it, the boss on it is beaten.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { BattlePageDialog } from '@/components/game/BattleDialogs';
import { dictationGameBattlePage } from '@/components/game/battle-view';

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  window.getSelection()?.removeAllRanges();
  vi.useRealTimers();
});

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const page = dictationGameBattlePage('chapter-1', null)!;
const finalPage = dictationGameBattlePage('final', null)!;

async function mount() {
  const host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  const onClose = vi.fn();
  const render = async (shown: typeof page | null) => {
    await act(async () =>
      root!.render(
        createElement(BattlePageDialog, {
          page: shown,
          portrait: 'boss',
          onClose,
        }),
      ),
    );
    await advance(50);
  };
  await render(null);
  return { render, onClose };
}

const dialog = () =>
  document.querySelector<HTMLElement>('[data-testid="battle-page"]');
const click = (element: Element) =>
  act(async () => (element as HTMLElement).click());
const paragraph = () => dialog()!.querySelector('article p')!;

describe('BattlePageDialog focus', () => {
  it('takes the focus to its title and gives it back on close', async () => {
    const behind = document.body.appendChild(document.createElement('button'));
    behind.focus();
    const view = await mount();

    await view.render(page);
    expect(dialog()!.contains(document.activeElement)).toBe(true);
    expect(document.activeElement!.textContent).toBe(page.heading);
    expect(document.activeElement!.getAttribute('tabindex')).toBe('-1');

    await view.render(null);
    await advance(500);
    expect(document.activeElement).toBe(behind);
  });
});

describe('BattlePageDialog taps', () => {
  it('ignores a tap for the first 400 ms', async () => {
    const view = await mount();
    await view.render(page);

    await advance(300);
    await click(paragraph());
    expect(view.onClose).not.toHaveBeenCalled();

    await advance(100);
    await click(paragraph());
    expect(view.onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the page under a click that ends a text selection', async () => {
    const view = await mount();
    await view.render(page);
    await advance(1_000);

    window.getSelection()!.selectAllChildren(paragraph());
    await click(paragraph());

    expect(view.onClose).not.toHaveBeenCalled();
  });

  const close = () =>
    [...dialog()!.querySelectorAll('button')].find(
      (button) => button.textContent === 'Đóng',
    )!;
  const pointer = (element: Element) =>
    act(async () => {
      element.dispatchEvent(
        new MouseEvent('click', { bubbles: true, detail: 1 }),
      );
    });

  it('does not take a pointer on Đóng that was meant for what it covered', async () => {
    const view = await mount();
    await view.render(page);

    await pointer(close());
    expect(view.onClose).not.toHaveBeenCalled();

    await advance(400);
    await pointer(close());
    expect(view.onClose).toHaveBeenCalledTimes(1);
  });

  it('never blocks Đóng from the keyboard', async () => {
    const view = await mount();
    await view.render(page);

    // Enter or Space on a button clicks it with no pointer count.
    await click(close());

    expect(view.onClose).toHaveBeenCalled();
  });

  it('never blocks Escape', async () => {
    const view = await mount();
    await view.render(page);

    await act(async () => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });

    expect(view.onClose).toHaveBeenCalled();
  });
});

describe('BattlePageDialog stamp line', () => {
  it('is written in the colour of the card it sits on', async () => {
    const view = await mount();
    await view.render(page);

    const stamp = dialog()!.querySelector('article p')!;
    expect(stamp.textContent).toBe(page.stamp);
    expect(stamp.className.split(/\s+/)).toContain('text-card-foreground');
    expect(stamp.className).not.toContain('text-primary');
  });
});

describe('BattlePageDialog boss', () => {
  it.each([
    ['a chapter page', page],
    ['the final page', finalPage],
  ])('shows the boss beaten on %s', async (_name, shown) => {
    const view = await mount();
    await view.render(shown);

    const boss = dialog()!.querySelector('[data-outcome="defeated"]')!;
    expect(boss.querySelector('.riff-game__foe')!.textContent).toBe('boss');
    expect(boss.querySelector('[data-testid="battle-stamp"]')!.textContent).toBe(
      'Hạ!',
    );
  });
});
