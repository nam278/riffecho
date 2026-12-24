// @vitest-environment happy-dom
/**
 * Tàng Kinh Các on mobile (ticket H3): the Ngộ tab is the card collection,
 * read from the stored journey and its card tiers.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DICTATION_GAME_VOLUME_1,
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
  type DictationGamePlay,
} from '@riff/lib/dictation-game';
import type { RiffStorage } from '@riff/lib/storage';

const shared = vi.hoisted(() => ({ cards: [] as unknown[] }));
vi.mock('@/platform/share', () => ({
  shareDictationGameCard: vi.fn(async (card: unknown) => {
    shared.cards.push(card);
    return 'shared';
  }),
}));

import { runBackLayer } from '@/app/back';
import { LibraryScreen } from '@/screens/Library';
import { DICTATION_GAME_SHARE_SUCCESS } from '@/game/share-model';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
beforeEach(() => {
  shared.cards = [];
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

async function open(
  ngos: string[],
  tiers: DictationGamePlay['tiers'] = {},
  cardsOf?: number,
  runs = 0,
  scriptures: string[] = [],
) {
  const base = createDefaultDictationGameProfile(0);
  const profile = {
    ...base,
    journey: {
      ...base.journey,
      tribulation: ngos.length,
      ngos,
      runs,
      scriptures,
    },
  } as typeof base;
  const storage = {
    getDictationGameState: async () => ({
      profile: ngos.length === 0 ? null : profile,
      play: { ...createDefaultDictationGamePlay(), tiers },
    }),
  } as unknown as RiffStorage;
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root!.render(
      createElement(LibraryScreen, {
        storage,
        onBack: () => undefined,
        onBackToPractice: () => undefined,
        cardsOf,
      }),
    ),
  );
  await settle();
  if (cardsOf === undefined) await press(button('Ngộ'));
}

const button = (text: string) =>
  [...document.querySelectorAll('button')].find(
    (node) => node.textContent?.trim() === text,
  )!;
const press = async (element: Element) => {
  await act(async () => (element as HTMLElement).click());
  await settle();
};
const card = () =>
  document.querySelector('[data-testid="battle-card-dialog"]');
const line = DICTATION_GAME_VOLUME_1.ngos[1]!;

describe('the card collection on mobile', () => {
  it('lays out the held cards with their tier and counts them', async () => {
    await open(['ngo-1', 'ngo-2'], { 'ngo-2': 'epic' });

    const faces = [...document.querySelectorAll('button[data-tier]')];
    expect(faces.map((face) => face.getAttribute('data-tier'))).toEqual([
      'common',
      'epic',
    ]);
    expect(document.body.textContent).toContain('· 2/9');
  });

  it('opens a card large and shares it from there', async () => {
    await open(['ngo-1', 'ngo-2'], { 'ngo-2': 'rare' });

    await press(document.querySelector('button[data-tier="rare"]')!);
    expect(card()!.textContent).toContain('Thẻ Hiếm');
    expect(card()!.textContent).toContain(line.text);
    expect(card()!.textContent).toContain('Quyển 1 · Chặng 1 · Ngộ #2');

    await press(button('Chia sẻ'));
    expect(shared.cards).toEqual([
      expect.objectContaining({ kind: 'ngo', body: line.text, tier: 'rare' }),
    ]);
    // The outcome is said where the button is.
    expect(card()!.querySelector('[role="status"]')!.textContent).toBe(
      'Đã tạo ảnh chia sẻ.',
    );
  });

  it('closes the card on Android back before the screen', async () => {
    await open(['ngo-1']);
    await press(document.querySelector('button[data-tier]')!);

    await act(async () => {
      expect(runBackLayer()).toBe(true);
    });
    await settle();

    expect(card()).toBeNull();
  });

  it('is all backs before the first card', async () => {
    await open([]);

    expect(document.querySelectorAll('button[data-tier]')).toHaveLength(0);
    expect(document.body.textContent).toContain('Chưa có thẻ nào');
    expect(document.body.textContent).toContain('Đã có 0/81 thẻ');
  });
});

describe('the card collection opened from Hành trình on mobile', () => {
  it('lands on the Ngộ tab of the quyển asked for, counted in one line', async () => {
    await open(['ngo-1', 'q2-ngo-1'], {}, 2);

    expect(button('Ngộ').getAttribute('aria-pressed')).toBe('true');
    expect(button('Quyển 2').getAttribute('aria-pressed')).toBe('true');
    expect(document.body.textContent).toContain('Đã có 1/81 thẻ');
    expect(document.body.textContent).not.toContain('81 thẻ ngộ');
  });
});

const chapterHeader = () =>
  document.querySelector<HTMLButtonElement>('section button[aria-expanded]')!;
const GONE = 'Thẻ chưa mở: quyển này đã qua, không nhận được nữa.';

describe('the card collection across quyển on mobile', () => {
  it('says which quyển is walked and which one is in play', async () => {
    await open(['ngo-1', 'q2-ngo-1'], {}, 2, 1);
    expect(document.body.textContent).not.toContain(GONE);
    expect(document.body.textContent).toContain('qua kiếp nạn 2 của quyển này');

    await press(button('Quyển 1'));

    expect(document.body.textContent).toContain(GONE);
    expect(document.body.textContent).not.toContain('qua kiếp nạn 2 của');
  });

  it('forgets what was folded in the quyển left behind', async () => {
    await open(['ngo-1', 'q2-ngo-1'], {}, 1, 1);
    await press(chapterHeader());
    expect(chapterHeader().getAttribute('aria-expanded')).toBe('false');

    await press(button('Quyển 2'));

    expect(chapterHeader().getAttribute('aria-expanded')).toBe('true');
  });

  it('leaves no share line of a closed card for the page reader', async () => {
    await open(['ngo-1'], {}, undefined, 0, ['chapter-1']);
    await press(document.querySelector('button[data-tier]')!);
    await press(button('Chia sẻ'));
    expect(card()!.querySelector('[role="status"]')).not.toBeNull();
    await press(button('Đóng'));

    await press(button('Trang kinh'));
    await press(document.querySelector('[aria-label^="Đọc "]')!);

    expect(document.body.textContent).toContain('Trang trước');
    expect(document.body.textContent).not.toContain(DICTATION_GAME_SHARE_SUCCESS);
  });
});
