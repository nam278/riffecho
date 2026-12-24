import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_LIBRARY_FINAL_LOCK_LABEL,
  dictationGameChapterLockLabel,
  dictationGameLibraryAllNgoProgress,
  dictationGameLibraryAllPageProgress,
  dictationGameLibraryEmptyShelf,
  dictationGameLibraryHasContent,
  dictationGameLibraryNgoGroups,
  dictationGameLibraryNgoProgress,
  dictationGameLibraryPageCards,
  dictationGameLibraryPageProgress,
  dictationGameLibraryReaderPages,
  dictationGameLibraryReaderPosition,
  dictationGameLibrarySummary,
  dictationGameLibraryVolumeSelection,
  dictationGameLibraryVolumes,
  type DictationGameLibraryProfileSlice,
} from '@/lib/dictation-game/library';
import {
  DICTATION_GAME_CHAPTERS,
  DICTATION_GAME_NGOS,
  DICTATION_GAME_VOLUME_COUNT,
  DICTATION_GAME_VOLUME_1,
  DICTATION_GAME_VOLUME_2,
  DICTATION_GAME_VOLUME_3,
  dictationGameFinalStatus,
} from '@/lib/dictation-game';

const VOLUME_1 = DICTATION_GAME_VOLUME_1;
/** The quyển id prefix one past the last shipped volume: always unknown. */
const NEXT = `q${DICTATION_GAME_VOLUME_COUNT + 1}`;

const ALL_CHAPTER_IDS = DICTATION_GAME_CHAPTERS.map(
  (chapter) => `chapter-${chapter.number}`,
);

function slice(
  overrides: Partial<DictationGameLibraryProfileSlice>,
): DictationGameLibraryProfileSlice {
  return { runs: 0, scriptures: [], ngos: [], tribulation: 0, ...overrides };
}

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
    expect(current(-5)).toEqual([1]);
  });
});

describe('Tàng Kinh Các reader navigation', () => {
  it('orders only unlocked pages as chapter-1…9 then final', () => {
    const pages = dictationGameLibraryReaderPages(
      ['chapter-3', 'chapter-1', 'final'],
    );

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
    const pages = dictationGameLibraryReaderPages(
      ['chapter-1', 'chapter-3', 'final'],
    );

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

  it('summarises both collection counts over every shipped volume', () => {
    expect(
      dictationGameLibrarySummary(['chapter-1', 'final'], ['ngo-1', 'ngo-2']),
    ).toBe('1/27 trang · 2/243 ngộ');
    expect(
      dictationGameLibrarySummary(
        ['chapter-1', 'q2-chapter-1', 'q2-final', 'q3-chapter-1'],
        ['ngo-1', 'q2-ngo-1', 'q2-ngo-2', 'q3-ngo-1', `${NEXT}-ngo-1`],
      ),
    ).toBe('3/27 trang · 4/243 ngộ');
    expect(dictationGameLibrarySummary([], [])).toBe('0/27 trang · 0/243 ngộ');
    expect(
      dictationGameLibraryAllPageProgress(['chapter-1', 'q2-chapter-3']).label,
    ).toBe('2/27 trang');
    expect(
      dictationGameLibraryAllNgoProgress(['ngo-1', 'q3-ngo-81']).label,
    ).toBe('2/243 ngộ');
  });

  it('opens the settings row for a profile holding only Quyển 2 ids', () => {
    expect(dictationGameLibraryHasContent([], ['q2-ngo-1'])).toBe(true);
    expect(dictationGameLibraryHasContent(['q2-final'], [])).toBe(true);
    expect(dictationGameLibraryHasContent([`${NEXT}-final`], [`${NEXT}-ngo-1`])).toBe(
      false,
    );
  });

  it('opens the settings row for a profile holding only Quyển 3 ids', () => {
    expect(dictationGameLibraryHasContent([], ['q3-ngo-1'])).toBe(true);
    expect(dictationGameLibraryHasContent(['q3-final'], [])).toBe(true);
  });
});

describe('Tàng Kinh Các with Quyển 2 ids', () => {
  const VOLUME_2 = DICTATION_GAME_VOLUME_2;

  it("shelves Quyển 2's own nine pages and its q2-final card", () => {
    const cards = dictationGameLibraryPageCards(
      ['chapter-1', 'final', 'q2-chapter-2', 'q2-final'],
      VOLUME_2,
    );

    expect(cards.map((card) => card.id)).toEqual([
      ...Array.from({ length: 9 }, (_, index) => `q2-chapter-${index + 1}`),
      'q2-final',
    ]);
    expect(cards[0]).toMatchObject({
      chapterName: 'Bình Đỉnh Sơn',
      bossId: 'boss-kim-giac-ngan-giac',
      unlocked: false,
    });
    expect(cards[1]).toMatchObject({ unlocked: true });
    expect(cards[9]).toMatchObject({
      kind: 'final',
      id: 'q2-final',
      title: 'Chân Kinh Đủ Chỉ Tiêu',
      unlocked: true,
    });
    expect(
      dictationGameLibraryPageProgress(['chapter-1', 'q2-chapter-2'], VOLUME_2)
        .label,
    ).toBe('1/9 trang');
  });

  it("groups Quyển 2's ngộ lines and hides the locked ones", () => {
    const groups = dictationGameLibraryNgoGroups(
      ['ngo-1', 'q2-ngo-1'],
      1,
      VOLUME_2,
    );

    expect(groups).toHaveLength(9);
    expect(groups[0]).toMatchObject({
      chapterName: 'Bình Đỉnh Sơn',
      openedCount: 1,
      current: true,
    });
    expect(groups[0]!.lines[0]).toMatchObject({
      id: 'q2-ngo-1',
      opened: true,
      text: VOLUME_2.ngos[0]!.text,
    });
    expect(groups[0]!.lines[1]).toMatchObject({ opened: false, text: null });
    expect(
      dictationGameLibraryNgoProgress(['ngo-1', 'q2-ngo-1'], VOLUME_2).label,
    ).toBe('1/81 ngộ');
  });

  it('reads Quyển 1 pages first, then Quyển 2, each ending on its own summary', () => {
    const pages = dictationGameLibraryReaderPages(
      ['q2-final', 'final', 'q2-chapter-1', 'chapter-9', `${NEXT}-final`],
    );

    expect(pages.map((entry) => entry.id)).toEqual([
      'chapter-9',
      'final',
      'q2-chapter-1',
      'q2-final',
    ]);
    expect(pages[1]!.page).toMatchObject({ kind: 'final', volume: 1 });
    expect(pages[3]!.page).toMatchObject({
      kind: 'final',
      volume: 2,
      title: 'Chân Kinh Đủ Chỉ Tiêu',
    });
    expect(dictationGameLibraryReaderPosition(pages, 'final')).toEqual({
      index: 1,
      total: 4,
      previousId: 'chapter-9',
      nextId: 'q2-chapter-1',
    });
  });
});

describe('Tàng Kinh Các grouped by quyển', () => {
  const VOLUME_2 = DICTATION_GAME_VOLUME_2;
  const q2Ids = Array.from({ length: 9 }, (_, index) => `q2-chapter-${index + 1}`);

  function views(runs: number, scriptures: string[] = [], ngos: string[] = []) {
    return dictationGameLibraryVolumes({
      runs,
      scriptures,
      ngos,
      tribulation: 0,
    });
  }

  it('fresh profile: Quyển 1 active+unlocked, Quyển 2/3 locked with no leak', () => {
    const views = dictationGameLibraryVolumes(slice({}));
    expect(views).toHaveLength(3);

    const [q1, q2, q3] = views;
    expect(q1?.run).toBe('now');
    expect(q1?.unlocked).toBe(true);
    expect(q1?.lockedLabel).toBeNull();
    expect(q1?.cards).toHaveLength(10);
    expect(q1?.cards.every((card) => !card.unlocked)).toBe(true);
    expect(q1?.pageProgress?.label).toBe('0/9 trang');
    expect(q1?.ngoProgress?.label).toBe('0/81 ngộ');
    expect(q1?.ngoGroups).toHaveLength(9);
    expect(q1?.ngoGroups[0]?.current).toBe(true);
    expect(
      q1?.ngoGroups.every((group) =>
        group.lines.every((line) => line.text === null),
      ),
    ).toBe(true);

    for (const locked of [q2, q3]) {
      expect(locked?.unlocked).toBe(false);
      expect(locked?.run).toBe('later');
      expect(locked?.cards).toEqual([]);
      expect(locked?.ngoGroups).toEqual([]);
      expect(locked?.pageProgress).toBeNull();
      expect(locked?.ngoProgress).toBeNull();
    }
    expect(q2?.lockedLabel).toBe('Thỉnh Kinh để mở Quyển 2');
    expect(q3?.lockedLabel).toBe('Thỉnh Kinh để mở Quyển 3');
  });

  it('opened page + ngộ unlock only their own card/line; unknown ids ignored', () => {
    const views = dictationGameLibraryVolumes(
      slice({
        tribulation: 9,
        scriptures: ['chapter-1', 'bogus-id'],
        ngos: ['ngo-1', 'ngo-9', 'q4-ngo-1'],
      }),
    );
    const q1 = views[0]!;
    const chapter1 = q1.cards.find(
      (card) => card.kind === 'chapter' && card.chapter === 1,
    );
    expect(chapter1?.unlocked).toBe(true);
    const chapter2 = q1.cards.find(
      (card) => card.kind === 'chapter' && card.chapter === 2,
    );
    expect(chapter2?.unlocked).toBe(false);
    if (chapter2?.kind === 'chapter') {
      expect(chapter2.lockedLabel).toBe('Hạ boss chặng 2 để nhận');
      expect(chapter2.bossId.length).toBeGreaterThan(0);
    }
    const final = q1.cards.find((card) => card.kind === 'final');
    expect(final?.unlocked).toBe(false);
    expect(q1.pageProgress?.label).toBe('1/9 trang');
    expect(q1.ngoProgress?.label).toBe('2/81 ngộ');

    const group1 = q1.ngoGroups[0]!;
    expect(group1.openedCount).toBe(2);
    expect(group1.current).toBe(false);
    expect(group1.lines[0]?.text).not.toBeNull();
    expect(group1.lines[1]?.text).toBeNull();
    expect(q1.ngoGroups[1]?.current).toBe(true);
  });

  it('lists every shipped quyển and marks the one being played', () => {
    const list = views(0);

    expect(list.map((view) => [view.number, view.label, view.run])).toEqual([
      [1, 'Quyển 1', 'now'],
      [2, 'Quyển 2', 'later'],
      [3, 'Quyển 3', 'later'],
    ]);
    const runs = (count: number) => views(count).map((view) => view.run);
    expect(runs(1)).toEqual(['past', 'now', 'later']);
    expect(views(1)[2]!.unlocked).toBe(false);
    expect(runs(2)).toEqual(['past', 'past', 'now']);
    // Runs past the last quyển replay it.
    expect(runs(9)).toEqual(['past', 'past', 'now']);
    // A corrupt run count plays the first quyển.
    expect(runs(Number.NaN)).toEqual(['now', 'later', 'later']);
  });

  it('locks Quyển 2 until reached or earned and renders no text from it', () => {
    const [first, second, third] = views(0, ['chapter-1'], ['ngo-1']);

    expect(first).toMatchObject({ unlocked: true, lockedLabel: null });
    // Quyển 3 is locked the same way and shows only its hint.
    expect(third).toMatchObject({
      unlocked: false,
      lockedLabel: 'Thỉnh Kinh để mở Quyển 3',
      cards: [],
      ngoGroups: [],
      pageProgress: null,
      ngoProgress: null,
    });
    expect(JSON.stringify(third)).not.toContain('Hoàng Phong Lĩnh');
    expect(JSON.stringify(third)).not.toContain('Truyền Kinh');
    expect(second).toMatchObject({
      unlocked: false,
      lockedLabel: 'Thỉnh Kinh để mở Quyển 2',
    });
    // Nothing of the locked quyển can reach the screen: no cards, no lines,
    // no counters.
    expect(second!.cards).toEqual([]);
    expect(second!.ngoGroups).toEqual([]);
    expect(second!.pageProgress).toBeNull();
    expect(second!.ngoProgress).toBeNull();
    expect(JSON.stringify(second)).not.toContain('Bình Đỉnh Sơn');
    expect(JSON.stringify(second)).not.toContain(VOLUME_2.ngos[0]!.text);
  });

  it('unlocks a quyển the run has not reached once the profile holds its ids', () => {
    // RIFFECHO_PERFECT on a fresh profile stores Quyển 2 pages at runs 0.
    const [first, second] = views(0, ['q2-chapter-1', 'q2-final']);
    expect(first).toMatchObject({ unlocked: true, run: 'now' });
    expect(second).toMatchObject({
      unlocked: true,
      run: 'later',
      lockedLabel: null,
      pageProgress: { opened: 1, total: 9 },
    });
    expect(second!.cards.map((card) => card.unlocked)).toContain(true);
    // It is readable but not the quyển being played: no run highlight.
    expect(second!.ngoGroups.some((group) => group.current)).toBe(false);

    // A single stored ngộ id is enough too.
    expect(views(0, [], ['q2-ngo-1'])[1]).toMatchObject({
      unlocked: true,
      ngoProgress: { opened: 1, total: 81 },
    });
    // An id of an unshipped quyển unlocks nothing.
    expect(views(0, [`${NEXT}-final`], [`${NEXT}-ngo-1`]).map((view) => view.unlocked)).toEqual(
      [true, false, false],
    );
  });

  it('unlocks Quyển 3 early once the profile holds one of its ids', () => {
    const [, second, third] = views(1, ['q3-chapter-2'], ['q3-ngo-1']);

    expect(second).toMatchObject({ unlocked: true, run: 'now' });
    expect(third).toMatchObject({
      unlocked: true,
      run: 'later',
      lockedLabel: null,
      pageProgress: { opened: 1, total: 9, label: '1/9 trang' },
      ngoProgress: { opened: 1, total: 81, label: '1/81 ngộ' },
    });
    expect(third!.cards.map((card) => card.id)).toContain('q3-final');
    expect(third!.ngoGroups[0]!.lines[0]).toMatchObject({
      id: 'q3-ngo-1',
      text: DICTATION_GAME_VOLUME_3.ngos[0]!.text,
    });
  });

  it('counts each quyển on its own', () => {
    const [first, second] = views(
      1,
      ['chapter-1', 'chapter-2', 'final', 'q2-chapter-1'],
      ['ngo-1', 'ngo-2', 'ngo-3', 'q2-ngo-1'],
    );

    expect(first).toMatchObject({
      unlocked: true,
      pageProgress: { opened: 2, total: 9, label: '2/9 trang' },
      ngoProgress: { opened: 3, total: 81, label: '3/81 ngộ' },
    });
    expect(second).toMatchObject({
      unlocked: true,
      pageProgress: { opened: 1, total: 9, label: '1/9 trang' },
      ngoProgress: { opened: 1, total: 81, label: '1/81 ngộ' },
    });
    expect(first!.cards.map((card) => card.id)).toContain('final');
    expect(second!.cards.map((card) => card.id)).toContain('q2-final');
    expect(second!.ngoGroups[0]!.lines[0]).toMatchObject({
      id: 'q2-ngo-1',
      text: VOLUME_2.ngos[0]!.text,
    });
  });

  it('follows the tribulation only in the quyển being played', () => {
    const list = dictationGameLibraryVolumes({
      runs: 1,
      scriptures: [],
      ngos: [],
      tribulation: 10,
    });

    expect(list[0]!.ngoGroups.some((group) => group.current)).toBe(false);
    expect(
      list[1]!.ngoGroups.filter((group) => group.current).map((g) => g.chapter),
    ).toEqual([2]);
  });

  it('opens on the quyển being played unless the learner picked another', () => {
    const list = views(1);

    expect(dictationGameLibraryVolumeSelection(list, null).number).toBe(2);
    expect(dictationGameLibraryVolumeSelection(list, 1).number).toBe(1);
    // An unknown pick falls back to the active quyển.
    expect(dictationGameLibraryVolumeSelection(list, 9).number).toBe(2);
    expect(dictationGameLibraryVolumeSelection(views(2), null).number).toBe(3);
    expect(dictationGameLibraryVolumeSelection(views(0), 3)).toMatchObject({
      number: 3,
      unlocked: false,
    });
    expect(dictationGameLibraryVolumeSelection(views(0), 2)).toMatchObject({
      number: 2,
      unlocked: false,
    });
  });

  it('reads quyển by quyển even when pages were opened interleaved', () => {
    const stored = ['q2-chapter-2', 'chapter-5', 'q2-chapter-1', 'chapter-1', 'q2-final', 'final'];
    const pages = dictationGameLibraryReaderPages(stored);
    const ids = pages.map((entry) => entry.id);

    expect(ids).toEqual([
      'chapter-1',
      'chapter-5',
      'final',
      'q2-chapter-1',
      'q2-chapter-2',
      'q2-final',
    ]);
    expect(dictationGameLibraryReaderPosition(pages, 'final')).toEqual({
      index: 2,
      total: 6,
      previousId: 'chapter-5',
      nextId: 'q2-chapter-1',
    });
    expect(dictationGameLibraryReaderPosition(pages, 'q2-chapter-1')).toEqual({
      index: 3,
      total: 6,
      previousId: 'final',
      nextId: 'q2-chapter-2',
    });
    expect(
      dictationGameLibraryReaderPosition(pages, 'q2-final')!.nextId,
    ).toBeNull();
  });

  it('reads an unreached quyển once the profile holds its pages', () => {
    const pages = dictationGameLibraryReaderPages([
      'chapter-1',
      ...q2Ids,
      'q2-final',
    ]);

    expect(pages.map((entry) => entry.id)).toEqual([
      'chapter-1',
      ...q2Ids,
      'q2-final',
    ]);
  });

  it('keeps a quyển with no stored ids out of the reader', () => {
    expect(
      dictationGameLibraryReaderPages(['chapter-1', `${NEXT}-final`]).map(
        (entry) => entry.id,
      ),
    ).toEqual(['chapter-1']);
  });

  it('reads Quyển 1, then 2, then 3, whatever order the pages were opened', () => {
    const pages = dictationGameLibraryReaderPages([
      'q3-final',
      'q2-chapter-1',
      'q3-chapter-1',
      'final',
      'q2-final',
      'chapter-1',
    ]);

    expect(pages.map((entry) => entry.id)).toEqual([
      'chapter-1',
      'final',
      'q2-chapter-1',
      'q2-final',
      'q3-chapter-1',
      'q3-final',
    ]);
    expect(dictationGameLibraryReaderPosition(pages, 'q2-final')).toEqual({
      index: 3,
      total: 6,
      previousId: 'q2-chapter-1',
      nextId: 'q3-chapter-1',
    });
    expect(pages[5]!.page).toMatchObject({
      kind: 'final',
      volume: 3,
      title: 'Chân Kinh Truyền Lại',
    });
    expect(
      dictationGameLibraryReaderPosition(pages, 'q3-final')!.nextId,
    ).toBeNull();
  });
});

describe('Tàng Kinh Các empty shelf', () => {
  const shelf = (runs: number, scriptures: string[] = []) =>
    dictationGameLibraryVolumes({ runs, scriptures, ngos: [], tribulation: 0 }).map(
      dictationGameLibraryEmptyShelf,
    );

  it('offers the way back to practice only in the quyển being played', () => {
    expect(shelf(0)).toEqual(['practice', null, null]);
    expect(shelf(1)).toEqual(['neutral', 'practice', null]);
    expect(shelf(2)).toEqual(['neutral', 'neutral', 'practice']);
    expect(shelf(8)).toEqual(['neutral', 'neutral', 'practice']);
    // A later quyển opened by one ngộ line has nowhere to practise from.
    const [, held] = dictationGameLibraryVolumes({
      runs: 0,
      scriptures: [],
      ngos: ['q2-ngo-1'],
      tribulation: 0,
    });
    expect(dictationGameLibraryEmptyShelf(held!)).toBe('neutral');
  });

  it('says nothing once the quyển holds a page or while it is locked', () => {
    expect(shelf(1, ['q2-chapter-1'])).toEqual(['neutral', null, null]);
    expect(shelf(1, ['chapter-1', 'q2-chapter-1'])).toEqual([null, null, null]);
    expect(shelf(0, ['q2-chapter-1'])).toEqual(['practice', null, null]);
    expect(shelf(2, ['q3-chapter-1'])).toEqual(['neutral', 'neutral', null]);
  });
});

describe('card tiers in the collection', () => {
  it('gives each held line its tier and a locked one none', () => {
    const [volume] = dictationGameLibraryVolumes({
      runs: 0,
      scriptures: [],
      ngos: ['ngo-1', 'ngo-2'],
      tiers: { 'ngo-2': 'epic', 'ngo-3': 'rare' },
      tribulation: 2,
    });

    expect(
      volume!.ngoGroups[0]!.lines.slice(0, 3).map((line) => line.tier),
    ).toEqual(['common', 'epic', null]);
  });
});
