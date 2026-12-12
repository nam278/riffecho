import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_LIBRARY_FINAL_LOCK_LABEL,
  dictationGameChapterLockLabel,
  dictationGameLibraryHasContent,
  dictationGameLibraryNgoGroups,
  dictationGameLibraryNgoProgress,
  dictationGameLibraryPageCards,
  dictationGameLibraryPageProgress,
  dictationGameLibraryReaderPages,
  dictationGameLibraryReaderPosition,
  dictationGameLibrarySummary,
} from '@/features/dictation-game/library';
import {
  DICTATION_GAME_CHAPTERS,
  DICTATION_GAME_NGOS,
  DICTATION_GAME_VOLUME_1,
  dictationGameFinalStatus,
} from '@/lib/dictation-game';

const VOLUME_1 = DICTATION_GAME_VOLUME_1;

const ALL_CHAPTER_IDS = DICTATION_GAME_CHAPTERS.map(
  (chapter) => `chapter-${chapter.number}`,
);

describe('Tàng Kinh Các page shelf', () => {
  it('lists the nine chapter cards and the final card in reading order', () => {
    const cards = dictationGameLibraryPageCards([], VOLUME_1);

    expect(cards).toHaveLength(10);
    expect(cards.map((card) => card.id)).toEqual([
      ...ALL_CHAPTER_IDS,
      'final',
    ]);
    expect(cards[0]).toMatchObject({
      kind: 'chapter',
      chapter: 1,
      chapterName: 'Thạch Hầu Xuất Thế',
      bossId: 'boss-hon-the-ma-vuong',
      title: 'Kinh Thử Việc',
      unlocked: false,
    });
    expect(cards[9]).toMatchObject({
      kind: 'final',
      title: 'Chân Kinh Tổng Kết',
      unlocked: false,
    });
  });

  it('locks unopened pages with the boss or tribulation hint', () => {
    const cards = dictationGameLibraryPageCards(
      ['chapter-2', 'final'],
      VOLUME_1,
    );
    const second = cards[1]!;

    expect(cards[0]).toMatchObject({
      unlocked: false,
      lockedLabel: 'Hạ boss chặng 1 để nhận',
    });
    expect(second).toMatchObject({
      unlocked: true,
      lockedLabel: 'Hạ boss chặng 2 để nhận',
    });
    expect(cards[2]).toMatchObject({ unlocked: false });
    expect(cards[9]).toMatchObject({
      unlocked: true,
      lockedLabel: DICTATION_GAME_LIBRARY_FINAL_LOCK_LABEL,
    });
    expect(dictationGameChapterLockLabel(5)).toBe(
      'Hạ boss chặng 5 để nhận',
    );
  });

  it('counts only opened chapter pages in the x/9 progress', () => {
    expect(dictationGameLibraryPageProgress([], VOLUME_1)).toEqual({
      opened: 0,
      total: 9,
      label: '0/9 trang',
    });
    expect(
      dictationGameLibraryPageProgress([
        'chapter-2',
        'chapter-9',
        'final',
        'chapter-10',
        'junk',
      ], VOLUME_1),
    ).toEqual({ opened: 2, total: 9, label: '2/9 trang' });
  });
});

describe('Tàng Kinh Các ngộ progress', () => {
  it('counts only valid opened ngộ ids in the y/81 progress', () => {
    expect(dictationGameLibraryNgoProgress([], VOLUME_1)).toEqual({
      opened: 0,
      total: 81,
      label: '0/81 ngộ',
    });
    expect(
      dictationGameLibraryNgoProgress([
        'ngo-1',
        'ngo-9',
        'ngo-81',
        'ngo-82',
        'ngo-0',
        'junk',
      ], VOLUME_1),
    ).toEqual({ opened: 3, total: 81, label: '3/81 ngộ' });
  });
});

describe('Tàng Kinh Các ngộ grouping', () => {
  it('groups all 81 lines into nine chapters and hides locked text', () => {
    const groups = dictationGameLibraryNgoGroups(
      ['ngo-1', 'ngo-10'],
      10,
      VOLUME_1,
    );

    expect(groups).toHaveLength(9);
    expect(groups.map((group) => group.chapter)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(groups.every((group) => group.lines.length === 9)).toBe(true);

    const first = groups[0]!;
    expect(first).toMatchObject({
      chapterName: 'Thạch Hầu Xuất Thế',
      theme: 'Ma mới công sở: thử việc, làm quen, nhóm chat công ty',
      openedCount: 1,
      total: 9,
    });
    expect(first.lines.map((line) => line.id)).toEqual(
      Array.from({ length: 9 }, (_, index) => `ngo-${index + 1}`),
    );
    expect(first.lines[0]).toMatchObject({
      opened: true,
      tribulation: 1,
      text: DICTATION_GAME_NGOS[0]!.text,
    });
    expect(first.lines[1]).toMatchObject({ opened: false, text: null });

    expect(groups[1]!.lines[0]).toMatchObject({
      id: 'ngo-10',
      opened: true,
      text: DICTATION_GAME_NGOS[9]!.text,
    });
  });

  it('highlights the chapter of the upcoming tribulation', () => {
    const current = (tribulation: number) =>
      dictationGameLibraryNgoGroups([], tribulation, VOLUME_1)
        .filter((group) => group.current)
        .map((group) => group.chapter);

    expect(current(0)).toEqual([1]);
    expect(current(1)).toEqual([1]);
    expect(current(9)).toEqual([2]);
    expect(current(80)).toEqual([9]);
    expect(current(81)).toEqual([9]);
  });
});

describe('Tàng Kinh Các reader navigation', () => {
  it('orders only unlocked pages as chapter-1…9 then final', () => {
    const pages = dictationGameLibraryReaderPages([
      'chapter-3',
      'chapter-1',
      'final',
    ]);

    expect(pages.map((entry) => entry.id)).toEqual([
      'chapter-1',
      'chapter-3',
      'final',
    ]);
    expect(pages[0]!.page).toMatchObject({
      kind: 'chapter',
      title: 'Kinh Thử Việc',
    });
    expect(pages[2]!.page).toMatchObject({ kind: 'final' });
    expect(dictationGameLibraryReaderPages([])).toEqual([]);
  });

  it('resolves previous/next inside the unlocked set', () => {
    const pages = dictationGameLibraryReaderPages([
      'chapter-1',
      'chapter-3',
      'final',
    ]);

    expect(dictationGameLibraryReaderPosition(pages, 'chapter-1')).toEqual({
      index: 0,
      total: 3,
      previousId: null,
      nextId: 'chapter-3',
    });
    expect(dictationGameLibraryReaderPosition(pages, 'chapter-3')).toEqual({
      index: 1,
      total: 3,
      previousId: 'chapter-1',
      nextId: 'final',
    });
    expect(dictationGameLibraryReaderPosition(pages, 'final')).toEqual({
      index: 2,
      total: 3,
      previousId: 'chapter-3',
      nextId: null,
    });
    expect(
      dictationGameLibraryReaderPosition(pages, 'chapter-2'),
    ).toBeNull();
  });

  it('leaves the final-page completeness to the content helper', () => {
    expect(dictationGameFinalStatus(['chapter-1'], VOLUME_1).complete).toBe(
      false,
    );
    expect(dictationGameFinalStatus(ALL_CHAPTER_IDS, VOLUME_1).complete).toBe(
      true,
    );
  });
});

describe('Tàng Kinh Các availability', () => {
  it('requires at least one valid opened page or ngộ line', () => {
    expect(dictationGameLibraryHasContent([], [])).toBe(false);
    expect(dictationGameLibraryHasContent(['junk'], ['ngo-0'])).toBe(false);
    expect(dictationGameLibraryHasContent(['chapter-1'], [])).toBe(true);
    expect(dictationGameLibraryHasContent(['final'], [])).toBe(true);
    expect(dictationGameLibraryHasContent([], ['ngo-1'])).toBe(true);
  });

  it('summarises both collection counts for the settings row', () => {
    expect(
      dictationGameLibrarySummary(['chapter-1', 'final'], ['ngo-1', 'ngo-2']),
    ).toBe('1/9 trang · 2/81 ngộ');
    expect(dictationGameLibrarySummary([], [])).toBe('0/9 trang · 0/81 ngộ');
  });
});
