// @vitest-environment happy-dom
/** The large card wears the small card's tier look (ruling D2). */
import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { BattleCardDialog } from '@/components/game/BattleDialogs';
import { BATTLE_TIER_FRAMES } from '@/components/game/BattlePanel';
import {
  BATTLE_TIER_NAMES,
  type BattleCardView,
} from '@/components/game/battle-view';
import type { DictationGameTier } from '@/lib/dictation-game';

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('data-theme-style');
});

async function open(
  tier: DictationGameTier,
  props: Partial<Parameters<typeof BattleCardDialog>[0]> = {},
  changeName: string | null = 'Thẻ mới',
) {
  const card: BattleCardView = {
    tier,
    tierName: BATTLE_TIER_NAMES[tier],
    changeName,
    text: 'một dòng ngộ',
    place: 'Quyển 1 · Chặng 2',
  };
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root!.render(
      createElement(BattleCardDialog, { card, onClose: vi.fn(), ...props }),
    ),
  );
  return document.querySelector<HTMLElement>(
    '[data-testid="battle-card-dialog"]',
  )!;
}

const MARKS = { common: 'circle', rare: 'diamond', epic: 'star' } as const;

describe('BattleCardDialog', () => {
  it.each([
    ['common', null],
    ['rare', 'from-accent/25'],
    ['epic', 'from-secondary/30'],
  ] as const)('wears the %s frame and tint', async (tier, tint) => {
    const dialog = await open(tier);
    const classes = dialog.className.split(/\s+/);

    expect(dialog.getAttribute('data-tier')).toBe(tier);
    // The frame of the small card, border for border.
    expect(classes).toEqual(
      expect.arrayContaining(
        BATTLE_TIER_FRAMES[tier]
          .split(' ')
          .filter((name) => name.startsWith('border-')),
      ),
    );
    // Its tint lies on an opaque surface, so the backdrop stays behind.
    expect(classes).toContain('bg-popover');
    if (tint !== null) expect(classes).toContain(tint);
    expect(
      dialog
        .querySelector('[data-testid="battle-medal"] svg')!
        .classList.contains(`lucide-${MARKS[tier]}`),
    ).toBe(true);
    expect(dialog.textContent).toContain(`Thẻ ${BATTLE_TIER_NAMES[tier]}`);
  });
});

describe('a card out of the collection', () => {
  it('says only where it belongs, with its own actions above Đóng', async () => {
    const dialog = await open(
      'rare',
      { children: createElement('button', { type: 'button' }, 'Chia sẻ') },
      null,
    );

    expect(dialog.textContent).toContain('Thẻ Hiếm');
    expect(dialog.textContent).not.toContain(' · Quyển');
    expect(dialog.textContent).toContain('Quyển 1 · Chặng 2');
    expect(
      [...dialog.querySelectorAll('button')].map((b) => b.textContent),
    ).toEqual(['Chia sẻ', 'Đóng']);
  });
});

describe('the Cực phẩm medal', () => {
  const medal = async (skin: string) => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = `:root { --foreground: rgb(1, 2, 3); }
${readFileSync('components/game/battle.css', 'utf8')}`;
    document.documentElement.setAttribute('data-theme-style', skin);
    const dialog = await open('epic');
    return getComputedStyle(
      dialog.querySelector('[data-testid="battle-medal"]')!,
    ).backgroundColor;
  };

  it('is ink in Tạp chí, which has no gold', async () => {
    expect(await medal('editorial')).toBe('rgb(1, 2, 3)');
  });

  it('stays gold elsewhere', async () => {
    expect(await medal('notebook')).not.toBe('rgb(1, 2, 3)');
  });
});
