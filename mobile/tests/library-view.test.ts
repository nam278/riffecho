import { describe, expect, it } from 'vitest';

import {
  dictationGameLibraryAllNgoProgress,
  dictationGameLibraryAllPageProgress,
  dictationGameLibraryEmptyShelf,
  dictationGameLibraryHasContent,
  dictationGameLibraryNgoGroups,
  dictationGameLibraryReaderPages,
  dictationGameLibraryReaderPosition,
  dictationGameLibrarySummary,
  dictationGameLibraryVolumeSelection,
  dictationGameLibraryVolumes,
  dictationGamePrestigeMissingLine,
  type DictationGameLibraryProfileSlice,
} from '@riff/lib/dictation-game/library';
import { DICTATION_GAME_VOLUMES } from '@riff/lib/dictation-game';

function slice(
  overrides: Partial<DictationGameLibraryProfileSlice>,
): DictationGameLibraryProfileSlice {
  return { runs: 0, scriptures: [], ngos: [], tribulation: 0, ...overrides };
}

describe('dictationGameLibraryVolumes (mobile port)', () => {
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

  it('runs pick the active quyển; held ids unlock a later quyển', () => {
    const views = dictationGameLibraryVolumes(
      slice({ runs: 1, scriptures: ['q2-chapter-1'] }),
    );
    expect(views.map((view) => view.run)).toEqual(['past', 'now', 'later']);
    expect(views[1]?.unlocked).toBe(true);
    expect(views[1]?.pageProgress?.label).toBe('1/9 trang');
    // Quyển 3 stays locked: nothing held and the run has not reached it.
    expect(views[2]?.unlocked).toBe(false);

    const held = dictationGameLibraryVolumes(
      slice({ ngos: ['q3-ngo-5'] }),
    );
    expect(held[2]?.unlocked).toBe(true);
    expect(held[2]?.run).toBe('later');
    expect(held[2]?.ngoProgress?.label).toBe('1/81 ngộ');
  });

  it('empty shelf: practice on the active quyển, neutral elsewhere unlocked', () => {
    const fresh = dictationGameLibraryVolumes(slice({}));
    expect(dictationGameLibraryEmptyShelf(fresh[0]!)).toBe('practice');
    expect(dictationGameLibraryEmptyShelf(fresh[1]!)).toBeNull();

    const held = dictationGameLibraryVolumes(slice({ ngos: ['q2-ngo-1'] }));
    expect(dictationGameLibraryEmptyShelf(held[1]!)).toBe('neutral');

    const opened = dictationGameLibraryVolumes(
      slice({ scriptures: ['chapter-1'] }),
    );
    expect(dictationGameLibraryEmptyShelf(opened[0]!)).toBeNull();
  });

  it('selection falls back to the active quyển for an unknown pick', () => {
    const views = dictationGameLibraryVolumes(slice({ runs: 2 }));
    expect(dictationGameLibraryVolumeSelection(views, null).number).toBe(3);
    expect(dictationGameLibraryVolumeSelection(views, 99).number).toBe(3);
    expect(dictationGameLibraryVolumeSelection(views, 1).number).toBe(1);
  });
});

describe('reader order + collection counters', () => {
  it('reader spans opened pages quyển by quyển, then final; position links neighbors', () => {
    const pages = dictationGameLibraryReaderPages([
      'q2-chapter-1',
      'chapter-2',
      'chapter-1',
      'final',
      'bogus',
    ]);
    expect(pages.map((entry) => entry.id)).toEqual([
      'chapter-1',
      'chapter-2',
      'final',
      'q2-chapter-1',
    ]);
    const atFinal = dictationGameLibraryReaderPosition(pages, 'final');
    expect(atFinal).toMatchObject({
      index: 2,
      total: 4,
      previousId: 'chapter-2',
      nextId: 'q2-chapter-1',
    });
    expect(dictationGameLibraryReaderPosition(pages, 'final')?.nextId).toBe(
      'q2-chapter-1',
    );
    expect(dictationGameLibraryReaderPosition(pages, 'chapter-9')).toBeNull();
    expect(dictationGameLibraryReaderPages([])).toEqual([]);
  });

  it('all-quyển counters and the Settings summary use shipped totals', () => {
    const scriptures = ['chapter-1', 'q2-chapter-3'];
    const ngos = ['ngo-1', 'q3-ngo-81'];
    expect(dictationGameLibraryAllPageProgress(scriptures).label).toBe(
      '2/27 trang',
    );
    expect(dictationGameLibraryAllNgoProgress(ngos).label).toBe('2/243 ngộ');
    expect(dictationGameLibrarySummary(scriptures, ngos)).toBe(
      '2/27 trang · 2/243 ngộ',
    );
    expect(dictationGameLibraryHasContent(scriptures, ngos)).toBe(true);
    expect(dictationGameLibraryHasContent([], [])).toBe(false);
    expect(dictationGameLibraryHasContent(['bogus'], ['q9-ngo-1'])).toBe(
      false,
    );
  });

  it('ngo groups clamp tribulation and mark the last chapter current at 81', () => {
    const q1 = DICTATION_GAME_VOLUMES[0]!;
    const atEnd = dictationGameLibraryNgoGroups([], 81, q1);
    expect(atEnd[8]?.current).toBe(true);
    expect(atEnd[0]?.current).toBe(false);
    const negative = dictationGameLibraryNgoGroups([], -5, q1);
    expect(negative[0]?.current).toBe(true);
  });

  it('prestige missing line names the quyển just ended', () => {
    const missing = dictationGamePrestigeMissingLine({
      volume: 1,
      openedChapters: 7,
      missingChapters: [3, 7],
      missingScriptureIds: ['chapter-3', 'chapter-7'],
      complete: false,
    });
    expect(missing).toContain('Quyển 1 còn thiếu 2 trang');
    expect(missing).toContain('chặng 3');
    const complete = dictationGamePrestigeMissingLine({
      volume: 2,
      openedChapters: 9,
      missingChapters: [],
      missingScriptureIds: [],
      complete: true,
    });
    expect(complete).toBe('Đủ 9/9 trang chặng — bản đầy đủ.');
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
