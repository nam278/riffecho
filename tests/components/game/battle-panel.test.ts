// @vitest-environment happy-dom
/**
 * What the battle panel does when touched (ticket H2). The copy and the
 * numbers are the view model's (battle-view.test.ts).
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { BattlePanel, type BattlePanelProps } from '@/components/game/BattlePanel';
import { dictationGameBattleView } from '@/components/game/battle-view';
import {
  applyDictationGameCheck,
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
} from '@/lib/dictation-game';

const NOW = Date.UTC(2026, 11, 9);

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

function ahead(rage: number, armedSkill: 'shield' | null = null) {
  return dictationGameBattleView({
    profile: createDefaultDictationGameProfile(NOW),
    play: { ...createDefaultDictationGamePlay(), rage },
    reward: null,
    armedSkill,
  });
}

/** A perfect check of the first sentence, which drops the first card. */
function checked() {
  const next = applyDictationGameCheck(
    {
      profile: createDefaultDictationGameProfile(NOW),
      play: createDefaultDictationGamePlay(),
    },
    { correct: 10, near: 0, missing: 0, wrong: 0, total: 10, extras: [] },
    { now: NOW },
  );
  return dictationGameBattleView({
    profile: next.profile,
    play: next.play,
    reward: next.reward,
    armedSkill: null,
  });
}

async function mount(props: Partial<BattlePanelProps> & Pick<BattlePanelProps, 'view'>) {
  const host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  const all: BattlePanelProps = {
    hero: null,
    foe: null,
    onArm: vi.fn(),
    onOpenCard: vi.fn(),
    ...props,
  };
  await act(async () => root!.render(createElement(BattlePanel, all)));
  return { host, all };
}

const chips = (host: HTMLElement) =>
  [...host.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')];

const press = (element: HTMLElement) => act(async () => element.click());

describe('BattlePanel', () => {
  it('arms an affordable skill and leaves a locked one alone', async () => {
    const { host, all } = await mount({ view: ahead(30) });
    const [shield, eyes] = chips(host);

    await press(shield!);
    await press(eyes!);

    expect(all.onArm).toHaveBeenCalledTimes(1);
    expect(all.onArm).toHaveBeenCalledWith('shield');
  });

  it('disarms the armed skill on a second tap', async () => {
    const { host, all } = await mount({ view: ahead(100, 'shield') });
    expect(chips(host)[0]!.getAttribute('aria-pressed')).toBe('true');

    await press(chips(host)[0]!);

    expect(all.onArm).toHaveBeenCalledWith(null);
  });

  it('keeps one quiet live region, and one row without chips when compact', async () => {
    const view = ahead(100);
    const { host } = await mount({ view, compact: true });

    expect(chips(host)).toHaveLength(0);
    expect(host.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(host.textContent).toContain(view.foe.name);
  });

  it('keeps the level and the skill badge off the face and the foe name', async () => {
    const { host } = await mount({ view: ahead(100, 'shield') });

    const level = host.querySelector<HTMLElement>('[data-testid="battle-level"]')!;
    // The number alone on the rim; a screen reader still hears the word.
    expect(level.textContent).toBe('Cấp 1');
    expect(level.querySelector('.sr-only')!.textContent).toBe('Cấp ');
    const badge = host.querySelector<HTMLElement>('[data-testid="battle-badge"]')!;
    // Both hang off the far side from the name and the bar.
    for (const corner of [level, badge]) {
      expect(corner.className).toContain('-left-1.5');
      expect(corner.className).not.toContain('right-');
    }
  });

  it('keeps the Phân Thân clones clear of the foe name and meter', async () => {
    const view = checked();
    const { host } = await mount({
      view: { ...view, result: { ...view.result!, used: 'clone' } },
    });
    const clones = [...host.querySelectorAll('.riff-game__clone')];
    expect(clones).toHaveLength(2);

    // In px of the 40px portrait; the column beside it starts after the gap.
    const column = 40 + 8;
    expect(host.querySelector('.riff-game__hero')!.parentElement!.parentElement!.className).toContain('gap-2');
    for (const clone of clones) {
      const [, sign, step] = /(-?)translate-x-([\d.]+)/.exec(clone.className)!;
      const scale = Number(/scale-(\d+)/.exec(clone.className)![1]) / 100;
      const right = 20 + (sign === '-' ? -1 : 1) * Number(step) * 4 + 20 * scale;
      expect(right).toBeLessThanOrEqual(column - 1);
    }
  });

  it.each([
    ['common', 'circle'],
    ['rare', 'diamond'],
    ['epic', 'star'],
  ] as const)('marks the small %s card with a %s', async (tier, mark) => {
    const view = checked();
    const card = { ...view.result!.card!, tier };
    const { host } = await mount({
      view: { ...view, result: { ...view.result!, card } },
    });

    expect(
      host.querySelector(`[data-tier] svg`)!.classList.contains(`lucide-${mark}`),
    ).toBe(true);
  });

  // "Lên cấp N" is wider than "+N XP"; at 320px the bar makes room for it.
  it('keeps the rage number and drops its bar while a level-up shows', async () => {
    const next = checked();
    const withXp = (xp: string, levelUp: boolean) => ({
      ...next,
      result: { ...next.result!, xp, levelUp },
    });
    const plain = await mount({ view: withXp('+160 XP', false) });
    expect(plain.host.querySelector('.riff-game__rage')).not.toBeNull();
    await act(async () => root?.unmount());

    const { host } = await mount({ view: withXp('Lên cấp 99', true) });
    expect(host.querySelector('.riff-game__rage')).toBeNull();
    expect(host.textContent).toContain(`Nộ ${next.rage}`);
  });

  it('opens the card the check dropped', async () => {
    const view = checked();
    const { host, all } = await mount({ view });

    await press(host.querySelector<HTMLElement>('[data-tier]')!);

    expect(all.onOpenCard).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[role="status"]')!.textContent).toBe(
      view.result!.announce,
    );
  });
});
