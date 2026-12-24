// @vitest-environment happy-dom
/**
 * One panel for the progress row and the game row (mobile spec §6.4/§6.5):
 * only the rows that apply, and no panel without a row.
 */
import { createElement, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it } from 'vitest';

import { PracticePanel } from '@/screens/PracticePanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

async function render(props: Partial<ComponentProps<typeof PracticePanel>>) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(PracticePanel, {
        focus: false,
        icon: 'captions',
        progress: null,
        game: null,
        ...props,
      }),
    );
  });
  return container;
}

const progress = { label: 'Đã luyện', total: 10, value: 3 };
const game = {
  level: 2,
  xp: 15,
  xpNext: 40,
  xpPercent: 37,
  streak: 4,
  tribulation: 7,
  tribulationTotal: 81,
  boss: null,
  rewardLine: 'Qua một kiếp nạn',
};

const labels = (container: HTMLElement) =>
  [...container.querySelectorAll('[role="progressbar"]')].map((node) =>
    node.getAttribute('aria-label'),
  );

describe('PracticePanel rows', () => {
  it('draws one panel with the progress row above the game row', async () => {
    const container = await render({ progress, game });

    expect(container.querySelectorAll('.comic-panel')).toHaveLength(1);
    expect(labels(container)).toEqual([
      'Đã luyện 3 trên 10 câu',
      'Cấp 2, 15 trên 40 XP',
    ]);
    const row = container.querySelector(
      '[aria-label="Hành trình Tây Du Ký"]',
    ) as HTMLElement;
    // A divider, not a second box.
    expect(row.className).toContain('border-t');
    expect(row.className).not.toContain('comic-panel');
  });

  it('shows only the progress row while the game is off', async () => {
    const container = await render({ progress });

    expect(container.querySelectorAll('.comic-panel')).toHaveLength(1);
    expect(labels(container)).toEqual(['Đã luyện 3 trên 10 câu']);
    expect(container.textContent).toContain('Đã luyện 3/10');
    expect(container.textContent).not.toContain('Cấp');
  });

  it('shows only the game row, without a divider, when there is no caption', async () => {
    for (const none of [null, { ...progress, total: 0, value: 0 }]) {
      const container = await render({ progress: none, game });
      expect(labels(container)).toEqual(['Cấp 2, 15 trên 40 XP']);
      expect(
        container.querySelector('[aria-label="Hành trình Tây Du Ký"]')
          ?.className,
      ).not.toContain('border-t');
    }
  });

  it('renders nothing when no row applies', async () => {
    const container = await render({});
    expect(container.innerHTML).toBe('');
  });

  it('keeps the reward line live and the meta text in normal case', async () => {
    const container = await render({ game });

    const reward = container.querySelector('[aria-live="polite"]');
    expect(reward?.textContent).toBe('Qua một kiếp nạn');
    const meta = [...container.querySelectorAll('span')].find((node) =>
      node.textContent?.startsWith('XP '),
    );
    expect(meta?.textContent).toBe('XP 15/40 · Chuỗi 4 · Kiếp 7/81');
    expect(meta?.className).not.toContain('uppercase');
  });

  it('shows the boss HP instead of the kiếp count while a boss stands', async () => {
    const container = await render({
      game: { ...game, boss: { hp: 180, hpMax: 300 } },
    });

    const meta = [...container.querySelectorAll('span')].find((node) =>
      node.textContent?.startsWith('XP '),
    );
    expect(meta?.textContent).toBe('XP 15/40 · Chuỗi 4 · Boss 180/300');
  });

  it('keeps the live region mounted, empty and unspaced, before a reward', async () => {
    const container = await render({ game: { ...game, rewardLine: null } });

    const reward = container.querySelector('[aria-live="polite"]');
    expect(reward).not.toBeNull();
    expect(reward?.textContent).toBe('');
    expect(reward?.className).not.toContain('mt-1');
  });

  it('pads its own top only in focus mode and keeps the 8px rhythm', async () => {
    const plain = (await render({ progress })).firstElementChild;
    const focused = (await render({ progress, focus: true })).firstElementChild;

    expect(plain?.className.split(/\s+/)).toEqual(
      expect.arrayContaining(['px-4', 'pb-2']),
    );
    expect(plain?.className).not.toContain('pt-2');
    expect(focused?.className).toContain('pt-2');
  });
});
