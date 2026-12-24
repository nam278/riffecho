// @vitest-environment happy-dom
/**
 * Tàng Kinh Các of the side panel (ticket H3): the Ngộ tab is the card
 * collection, read from the stored journey and its card tiers.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ScriptureLibrary } from '@/features/dictation-game/components/ScriptureLibrary';
import type { DictationGameShareCardModel } from '@/features/dictation-game/share';
import { DICTATION_GAME_VOLUME_1 } from '@/lib/dictation-game';

const shared = vi.hoisted(() => ({ cards: [] as unknown[] }));
vi.mock('@/features/dictation-game/share-canvas', () => ({
  exportDictationGameShareCard: async (card: unknown) => {
    shared.cards.push(card);
    return true;
  },
}));

const data: Record<string, unknown> = {};

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;

beforeEach(() => {
  shared.cards = [];
  for (const key of Object.keys(data)) delete data[key];
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async (keys?: string | string[] | null) =>
          Object.fromEntries(
            (keys == null ? Object.keys(data) : [keys].flat())
              .filter((key) => key in data)
              .map((key) => [key, structuredClone(data[key])]),
          ),
        set: async (items: Record<string, unknown>) => {
          Object.assign(data, items);
        },
        remove: async () => undefined,
      },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

function journey(
  ngos: string[],
  tiers: Record<string, string> = {},
  runs = 0,
) {
  data['game:dictation'] = {
    version: 1,
    level: 2,
    xp: 10,
    streak: 0,
    bestStreak: 0,
    totalSentences: ngos.length,
    totalPerfect: 0,
    journey: { tribulation: ngos.length, runs, scriptures: [], ngos },
    updatedAt: 1,
  };
  data['game:play'] = { version: 1, rage: 0, bossDamage: 0, tiers };
}

async function open() {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root!.render(
      createElement(ScriptureLibrary, { open: true, onOpenChange: vi.fn() }),
    ),
  );
  await settle();
  await press(button('Ngộ'));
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

describe('the card collection in the side panel', () => {
  it('lays out the held cards with their tier and counts them', async () => {
    journey(['ngo-1', 'ngo-2'], { 'ngo-2': 'epic' });
    await open();

    const faces = [...document.querySelectorAll('button[data-tier]')];
    expect(faces.map((face) => face.getAttribute('data-tier'))).toEqual([
      'common',
      'epic',
    ]);
    expect(document.body.textContent).toContain('· 2/9');
    expect(document.body.textContent).toContain('Đã có 2/81 thẻ');
    // One line says it, not two.
    expect(document.body.textContent).not.toContain('81 thẻ ngộ');
    expect(document.body.textContent).not.toContain('2/81 ngộ');
  });

  it('opens a card large and shares it from there', async () => {
    journey(['ngo-1', 'ngo-2'], { 'ngo-2': 'rare' });
    await open();

    await press(document.querySelector('button[data-tier="rare"]')!);
    expect(card()!.textContent).toContain('Thẻ Hiếm');
    expect(card()!.textContent).toContain(line.text);
    expect(card()!.textContent).toContain('Quyển 1 · Chặng 1 · Ngộ #2');

    await press(button('Chia sẻ'));
    expect(shared.cards).toEqual([
      expect.objectContaining({
        kind: 'ngo',
        filename: 'riffecho-ngo-2.png',
        body: line.text,
        tier: 'rare',
      } satisfies Partial<DictationGameShareCardModel>),
    ]);

    await press(button('Đóng'));
    expect(card()).toBeNull();
  });

  it('is all backs before the first card', async () => {
    await open();

    expect(document.querySelectorAll('button[data-tier]')).toHaveLength(0);
    expect(document.body.textContent).toContain('Chưa có thẻ nào');
    expect(document.body.textContent).toContain('Đã có 0/81 thẻ');
  });
});

describe('the card collection opened from Hành trình', () => {
  it('lands on the Ngộ tab of the quyển asked for', async () => {
    journey(['ngo-1']);
    root = createRoot(document.body.appendChild(document.createElement('div')));
    const render = (open: boolean, cardsOf: number | null) =>
      act(async () =>
        root!.render(
          createElement(ScriptureLibrary, {
            open,
            cardsOf,
            onOpenChange: vi.fn(),
          }),
        ),
      );
    await render(false, null);

    await render(true, 2);
    await settle();

    expect(
      button('Ngộ').getAttribute('aria-selected'),
    ).toBe('true');
    expect(
      document.querySelector('[aria-pressed="true"]')!.textContent,
    ).toContain('Quyển 2');
  });
});

const chapterHeader = () =>
  document.querySelector<HTMLButtonElement>('section button[aria-expanded]')!;
const GONE = 'Thẻ chưa mở: quyển này đã qua, không nhận được nữa.';

describe('the card collection across quyển', () => {
  it('says which quyển is walked and which one is in play', async () => {
    journey(['ngo-1', 'q2-ngo-1'], {}, 1);
    await open();
    expect(document.body.textContent).not.toContain(GONE);
    expect(document.body.textContent).toContain('qua kiếp nạn 2 của quyển này');

    await press(button('Quyển 1'));

    expect(document.body.textContent).toContain(GONE);
    expect(document.body.textContent).not.toContain('qua kiếp nạn 2 của');
  });

  it('forgets what was folded in the quyển left behind', async () => {
    journey(['ngo-1', 'q2-ngo-1'], {}, 1);
    await open();
    await press(button('Quyển 1'));
    await press(chapterHeader());
    expect(chapterHeader().getAttribute('aria-expanded')).toBe('false');

    await press(button('Quyển 2'));

    expect(chapterHeader().getAttribute('aria-expanded')).toBe('true');
  });

  it('lets a long card scroll', async () => {
    journey(['ngo-1']);
    await open();
    await press(document.querySelector('button[data-tier]')!);

    expect(card()!.className).toContain('overflow-y-auto');
    expect(card()!.className).toContain('max-h-[calc(100dvh-2rem)]');
  });

  it('puts the large card away with the library', async () => {
    journey(['ngo-1']);
    await open();
    await press(document.querySelector('button[data-tier]')!);
    expect(card()).not.toBeNull();

    // The parent is a stub and keeps the library open.
    await press(button('Close'));

    expect(card()).toBeNull();
  });
});
