// @vitest-environment happy-dom
/**
 * Hành trình layout (mobile spec §6.6, 2026-12-24): 16px gutter, no
 * repeated level in the subtitle, upcoming chapters as one compact row
 * with their details in the sheet.
 */
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
  type DictationGamePlay,
} from '@riff/lib/dictation-game';
import { mutedMisses } from '@riff/tests-support/theme-contrast';

const shared = vi.hoisted(() => ({ cards: [] as unknown[] }));
vi.mock('@/platform/share', () => ({
  shareImageBlob: vi.fn(async () => 'shared'),
  shareDictationGameCard: vi.fn(async (card: unknown) => {
    shared.cards.push(card);
    return 'shared';
  }),
}));

import { JourneyScreen } from '@/screens/Journey';

import { dictationGameJourneyView } from '@/state/journey-view';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];
const profile = createDefaultDictationGameProfile(0);
const view = dictationGameJourneyView(profile);

async function renderJourney(
  props: {
    profile?: typeof profile;
    play?: DictationGamePlay;
    focusCards?: boolean;
    onOpenCards?: (volume: number) => void;
  } = {},
) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(JourneyScreen, {
        profile: props.profile ?? profile,
        play: props.play ?? createDefaultDictationGamePlay(),
        onPrestige: async () => true,
        onResetGame: async () => true,
        onOpenLibrary: () => undefined,
        onOpenCards: props.onOpenCards ?? (() => undefined),
        focusCards: props.focusCards,
      }),
    );
  });
  return container;
}

function chapterRows(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLButtonElement>('ol > li > button')];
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

describe('Hành trình layout', () => {
  it('uses the 16px gutter and leaves the level to the stats row', async () => {
    const container = await renderJourney();
    const title = container.querySelector('h1');
    expect(title?.closest('.overflow-y-auto')?.className).toContain('px-4');
    const subtitle = title?.nextElementSibling;
    expect(subtitle?.textContent).toBe(
      `${view.progressLabel} · ${view.runLabel}`,
    );
  });

  it('keeps the current chapter card detailed', async () => {
    const container = await renderJourney();
    const current = chapterRows(container)[0];
    const chapter = view.chapters[0]!;
    expect(current?.textContent).toContain(chapter.theme);
    expect(current?.textContent).toContain(chapter.boss.name);
    expect(current?.textContent).toContain(chapter.statusLabel);
  });

  it('collapses an upcoming chapter to number, name, lock and count', async () => {
    const container = await renderJourney();
    const row = chapterRows(container)[1];
    const chapter = view.chapters[1]!;
    expect(row?.textContent).toBe(
      `${chapter.number}Chặng ${chapter.number} · ${chapter.name}0/9`,
    );
    expect(row?.querySelector('[role="img"][aria-label="Chưa tới"]')).not.toBeNull();
    expect(row?.className).toContain('min-h-11');
  });

  it('shows theme, boss and companion of an upcoming chapter in its sheet', async () => {
    const container = await renderJourney();
    const index = view.chapters.findIndex(
      (entry) => entry.status === 'upcoming' && entry.companion !== null,
    );
    const chapter = view.chapters[index]!;
    await act(async () => {
      chapterRows(container)[index]?.click();
    });
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain(chapter.theme);
    expect(dialog?.textContent).toContain(chapter.boss.name);
    expect(dialog?.textContent).toContain(chapter.boss.title);
    expect(dialog?.textContent).toContain(chapter.companion!.name);
    expect(dialog?.textContent).toContain('Chưa tới · 0/9 kiếp nạn');
  });
});

describe('Hành trình card counts', () => {
  it('counts the cards of the quyển by tier in place of the ngộ number', async () => {
    const container = await renderJourney({
      profile: {
        ...profile,
        journey: {
          ...profile.journey,
          tribulation: 3,
          ngos: ['ngo-1', 'ngo-2', 'ngo-3'],
        },
      },
      play: {
        ...createDefaultDictationGamePlay(),
        tiers: { 'ngo-2': 'epic' },
      },
    });
    const counts = container.querySelector('[data-testid="tier-counts"]')!;

    expect(counts.textContent).toContain('Thẻ Quyển 1');
    expect(counts.textContent).toContain('3/81');
    expect(
      [...counts.querySelectorAll('[data-tier]')].map((item) => item.textContent),
    ).toEqual(['Thường 2', 'Hiếm 0', 'Cực phẩm 1']);
    expect(container.textContent).not.toContain('Ngộ Q1');
  });

  it('opens the collection of the quyển from one button holding the block', async () => {
    const onOpenCards = vi.fn();
    const container = await renderJourney({ onOpenCards });
    const counts = container.querySelector<HTMLElement>(
      '[data-testid="tier-counts"]',
    )!;

    expect(counts.tagName).toBe('BUTTON');
    expect(counts.className).toContain('min-h-11');
    expect(document.activeElement).not.toBe(counts);
    await act(async () => counts.click());

    expect(onOpenCards).toHaveBeenCalledWith(1);
  });

  it('takes the focus back on the way back from the collection', async () => {
    const container = await renderJourney({ focusCards: true });

    expect(document.activeElement).toBe(
      container.querySelector('[data-testid="tier-counts"]'),
    );
  });
});

describe('the companions hint', () => {
  it('says it plainly', async () => {
    const container = await renderJourney();

    expect(container.textContent).toContain(
      'Bạn đồng hành gia nhập khi bạn qua chặng. Không đổi cách chấm.',
    );
    expect(container.textContent).not.toContain('Companion');
  });
});

describe('sharing the newest ngộ line from Hành trình', () => {
  it('carries its tier', async () => {
    const container = await renderJourney({
      profile: {
        ...profile,
        journey: { ...profile.journey, tribulation: 2, ngos: ['ngo-1', 'ngo-2'] },
      },
      play: {
        ...createDefaultDictationGamePlay(),
        tiers: { 'ngo-2': 'epic' },
      },
    });
    const press = async (text: string) => {
      const target = [...container.querySelectorAll('button')].find((node) =>
        node.textContent?.trim().startsWith(text),
      )!;
      await act(async () => target.click());
    };

    await press('Chia sẻ');
    await press('Ngộ mới nhất');

    expect(shared.cards).toEqual([
      expect.objectContaining({ kind: 'ngo', tier: 'epic' }),
    ]);
  });
});

describe('the chapters walked', () => {
  it('keep their muted words at 4.5:1 in all ten pairs', async () => {
    // Chapter 1 cleared, chapter 2 passed without its page, chapter 3 current.
    const container = await renderJourney({
      profile: {
        ...profile,
        journey: {
          ...profile.journey,
          tribulation: 18,
          scriptures: ['chapter-1'],
        },
      },
    });
    const rows = chapterRows(container);

    expect(rows[2]!.getAttribute('aria-current')).toBe('step');
    // Primary text misses 4.5:1 on the card in Băng từ and Phòng thu light.
    expect(rows[2]!.querySelectorAll('span.text-primary')).toHaveLength(0);
    expect(
      mutedMisses(readFileSync('src/styles.css', 'utf8'), rows),
    ).toEqual([]);
  });
});
