// @vitest-environment happy-dom
/**
 * The card collection of Tàng Kinh Các (ticket H3): nine cards a chapter,
 * face up with its tier or face down with its number. Shared by both apps.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { NgoCardGrid, type NgoCardGridProps } from '@/components/game/NgoCardGrid';
import { BATTLE_TIER_FRAMES } from '@/components/game/BattlePanel';
import type { DictationGameTier } from '@/lib/dictation-game';

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

type Chapter = NgoCardGridProps['chapters'][number];

/** A chapter holding the cards named by `held`: its number to its tier. */
function chapter(
  number: number,
  held: Record<number, DictationGameTier> = {},
  current = false,
): Chapter {
  const lines = Array.from({ length: 9 }, (_, i) => {
    const tribulation = (number - 1) * 9 + i + 1;
    const tier = held[tribulation] ?? null;
    return {
      id: `ngo-${tribulation}`,
      tribulation,
      opened: tier !== null,
      text: tier === null ? null : `dòng ngộ số ${tribulation}`,
      tier,
    };
  });
  return {
    chapter: number,
    chapterName: `tên chặng ${number}`,
    theme: `chủ đề ${number}`,
    current,
    openedCount: Object.keys(held).length,
    total: 9,
    lines,
  };
}

async function mount(
  chapters: Chapter[],
  props: Partial<NgoCardGridProps> = {},
) {
  const host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  const onOpen = vi.fn();
  await act(async () =>
    root!.render(
      createElement(NgoCardGrid, {
        chapters,
        run: 'now',
        volumeNumber: 1,
        currentLabel: 'Đang ở chặng này',
        headingLevel: 'h3',
        onOpen,
        ...props,
      }),
    ),
  );
  return { host, onOpen };
}

const sections = (host: HTMLElement) => [...host.querySelectorAll('section')];
const header = (section: Element) =>
  section.querySelector<HTMLButtonElement>('h3 button')!;
const cards = (section: Element) => [...section.querySelectorAll('li')];
const press = (element: HTMLElement) => act(async () => element.click());

describe('NgoCardGrid', () => {
  it('heads each chapter with its name and how many cards it holds', async () => {
    const { host } = await mount([chapter(2, { 10: 'common', 12: 'rare' })]);

    expect(header(sections(host)[0]!).textContent).toBe(
      'Chặng 2 · tên chặng 2 · 2/9',
    );
  });

  it('lays out nine cards in three columns', async () => {
    const { host } = await mount([chapter(1, { 1: 'common' })]);

    expect(cards(sections(host)[0]!)).toHaveLength(9);
    expect(sections(host)[0]!.querySelector('ul')!.className).toContain(
      'grid-cols-3',
    );
  });

  it.each([
    ['common', 'Thường', 'circle'],
    ['rare', 'Hiếm', 'diamond'],
    ['epic', 'Cực phẩm', 'star'],
  ] as const)(
    'shows a held %s card face up with its mark, name and line',
    async (tier, name, mark) => {
      const { host, onOpen } = await mount([chapter(1, { 3: tier })]);
      const card = cards(sections(host)[0]!)[2]!.querySelector('button')!;

      expect(card.getAttribute('data-tier')).toBe(tier);
      expect(card.className).toContain(BATTLE_TIER_FRAMES[tier].split(' ')[0]!);
      expect(card.getAttribute('aria-label')).toBe(
        `Xem thẻ ${name} #3: dòng ngộ số 3`,
      );
      expect(card.textContent).toContain(name);
      expect(card.textContent).toContain('#3');
      expect(card.textContent).toContain('dòng ngộ số 3');
      expect(card.querySelector(`svg.lucide-${mark}`)).not.toBeNull();

      await press(card);
      expect(onOpen).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'ngo-3', tier }),
        expect.objectContaining({ chapter: 1 }),
      );
    },
  );

  it.each([
    ['now', 'qua kiếp nạn 2 của quyển này để nhận'],
    ['past', 'quyển này đã qua, không nhận được nữa'],
    ['later', 'chưa tới quyển này'],
  ] as const)(
    'shows a locked card of a quyển played %s face down, saying why',
    async (run, why) => {
      const { host } = await mount([chapter(1, { 1: 'common' })], { run });
      const card = cards(sections(host)[0]!)[1]!;

      expect(card.querySelector('button')).toBeNull();
      expect(card.querySelector('.sr-only')!.textContent).toBe(
        `Thẻ #2 chưa mở: ${why}`,
      );
      // The number is what the back shows.
      expect(card.querySelector('[aria-hidden="true"]')!.textContent).toBe('2');
    },
  );

  it('mounts the cards of a chapter not reached only once it is opened', async () => {
    const { host } = await mount([
      chapter(1, { 1: 'common' }),
      chapter(2, {}, true),
      chapter(3),
    ]);
    const [held, current, ahead] = sections(host);

    expect(cards(held!)).toHaveLength(9);
    expect(cards(current!)).toHaveLength(9);
    expect(current!.textContent).toContain('Đang ở chặng này');
    expect(cards(ahead!)).toHaveLength(0);
    expect(header(ahead!).getAttribute('aria-expanded')).toBe('false');

    await press(header(ahead!));
    expect(cards(ahead!)).toHaveLength(9);
    expect(header(ahead!).getAttribute('aria-expanded')).toBe('true');

    await press(header(held!));
    expect(cards(held!)).toHaveLength(0);
  });

  it('opens the first chapter of an empty quyển and says how to start', async () => {
    const { host } = await mount([chapter(1), chapter(2)]);

    expect(cards(sections(host)[0]!)).toHaveLength(9);
    expect(cards(sections(host)[1]!)).toHaveLength(0);
    expect(host.textContent).toContain('Chưa có thẻ nào');
  });

  it('says "Quyển này" when the empty quyển in play is a later one', async () => {
    const { host } = await mount([chapter(1)], { volumeNumber: 2 });

    expect(host.textContent).toContain(
      'Quyển này chưa có thẻ nào. Qua một kiếp nạn để lật thẻ đầu tiên.',
    );
  });

  it('gives no way to start where no card can be earned', async () => {
    const { host } = await mount([chapter(1)], { run: 'past' });

    expect(host.textContent).not.toContain('chưa có thẻ nào');
    expect(host.textContent).not.toContain('Chưa có thẻ nào');
  });

  const GONE = 'Thẻ chưa mở: quyển này đã qua, không nhận được nữa.';
  const visible = (host: HTMLElement) =>
    [...host.querySelectorAll('p')].filter((p) => p.textContent === GONE);
  const full = Object.fromEntries(
    Array.from({ length: 9 }, (_, i) => [i + 1, 'common' as const]),
  );

  it('says once, above a past quyển, that its missing cards are gone', async () => {
    const { host } = await mount(
      [chapter(1, { 1: 'common' }), chapter(2)],
      { run: 'past' },
    );

    expect(visible(host)).toHaveLength(1);
    expect(visible(host)[0]!.className).not.toContain('sr-only');
    // Above the first chapter.
    expect(host.querySelector('section')!.previousElementSibling).toBe(
      visible(host)[0],
    );
  });

  it.each([
    ['a past quyển holding every card', { run: 'past' }, full],
    ['the quyển in play', { run: 'now' }, { 1: 'common' }],
    ['a quyển not reached', { run: 'later' }, { 1: 'common' }],
  ] as const)('says nothing of the kind for %s', async (_name, props, held) => {
    const { host } = await mount([chapter(1, held)], props);

    expect(visible(host)).toHaveLength(0);
  });
});
