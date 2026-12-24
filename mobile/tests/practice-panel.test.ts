// @vitest-environment happy-dom
/**
 * One panel for the progress row and the battle panel (mobile spec §6.4/§6.5,
 * ticket H2): only what applies, folded while typing, nothing without a row.
 */
import { createElement, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it } from 'vitest';

import { dictationGameBattleView } from '@riff/components/game/battle-view';
import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
} from '@riff/lib/dictation-game';

import { PracticePanel, type PracticeGame } from '@/screens/PracticePanel';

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

function game(overrides: Partial<PracticeGame> = {}): PracticeGame {
  return {
    view: dictationGameBattleView({
      profile: createDefaultDictationGameProfile(),
      play: createDefaultDictationGamePlay(),
      reward: null,
      armedSkill: null,
    }),
    compact: false,
    onArm: () => undefined,
    onOpenCard: () => undefined,
    ...overrides,
  };
}

const labels = (container: HTMLElement) =>
  [...container.querySelectorAll('[role="progressbar"]')].map((node) =>
    node.getAttribute('aria-label'),
  );
const battle = (container: HTMLElement) =>
  container.querySelector('[aria-label="Hành trình Tây Du Ký"]');

describe('PracticePanel rows', () => {
  it('draws one panel with the progress row above the fight', async () => {
    const container = await render({ progress, game: game() });

    expect(container.querySelectorAll('.comic-panel')).toHaveLength(1);
    expect(labels(container)).toEqual(['Đã luyện 3 trên 10 câu']);
    expect(battle(container)?.textContent).toContain('Kiếp 1/9');
    expect(battle(container)?.textContent).toContain('Hộ Thể');
    expect(battle(container)?.className).not.toContain('comic-panel');
  });

  it('folds to the fight alone while the learner types or records', async () => {
    const container = await render({
      progress,
      game: game({ compact: true }),
    });

    expect(labels(container)).toEqual([]);
    expect(battle(container)?.textContent).toContain('Kiếp 1/9');
    expect(battle(container)?.textContent).not.toContain('Hộ Thể');
  });

  it('shows only the progress row while the game is off', async () => {
    const container = await render({ progress });

    expect(container.querySelectorAll('.comic-panel')).toHaveLength(1);
    expect(labels(container)).toEqual(['Đã luyện 3 trên 10 câu']);
    expect(container.textContent).toContain('Đã luyện 3/10');
    expect(battle(container)).toBeNull();
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it('shows only the fight when there is no caption', async () => {
    for (const none of [null, { ...progress, total: 0, value: 0 }]) {
      const container = await render({ progress: none, game: game() });
      expect(labels(container)).toEqual([]);
      expect(battle(container)).not.toBeNull();
    }
  });

  it('renders nothing when no row applies', async () => {
    const container = await render({});
    expect(container.innerHTML).toBe('');
  });

  it('keeps one live region mounted before a reward', async () => {
    const container = await render({ game: game() });

    const live = container.querySelectorAll('[role="status"], [aria-live]');
    expect(live).toHaveLength(1);
    expect(live[0]?.textContent).toBe('');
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
