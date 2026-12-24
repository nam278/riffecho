import { describe, expect, it } from 'vitest';

import {
  createDefaultDictationGameProfile,
  type DictationGameProfile,
} from '@riff/lib/dictation-game';

import {
  dictationGameJourneyRecentNgos,
  dictationGameJourneyView,
  dictationGamePrestigeEyebrow,
  dictationGamePrestigeNextLine,
  dictationGamePrestigeSummaryLine,
  dictationGamePrestigeView,
} from '@/state/journey-view';

function profileWith(
  overrides: Partial<DictationGameProfile['journey']>,
): DictationGameProfile {
  const base = createDefaultDictationGameProfile(0);
  return {
    ...base,
    journey: { ...base.journey, ...overrides },
  };
}

describe('dictationGameJourneyView (mobile port)', () => {
  it('fresh profile: chapter 1 current at 0/9, everything else upcoming', () => {
    const view = dictationGameJourneyView(
      createDefaultDictationGameProfile(0),
    );
    expect(view.progressLabel).toBe('0/81 kiếp nạn');
    expect(view.volumeNumber).toBe(1);
    expect(view.runLabel).toBe('Ván 1 · Quyển 1');
    expect(view.chapters).toHaveLength(9);
    expect(view.chapters[0]?.status).toBe('current');
    expect(view.chapters[0]?.statusLabel).toBe(
      'Đang ở chặng này · 0/9 kiếp nạn',
    );
    expect(
      view.chapters.slice(1).every((chapter) => chapter.status === 'upcoming'),
    ).toBe(true);
    expect(view.pagesOpened).toBe(0);
    expect(view.totalPages).toBe(9);
    expect(view.ngosOpened).toBe(0);
    expect(view.totalNgos).toBe(81);
    expect(view.recentNgos).toEqual([]);
    // At least the from-the-start companion is unlocked at tribulation 0.
    expect(
      view.companions.some((companion) => companion.unlocked),
    ).toBe(true);
    expect(view.player.name.length).toBeGreaterThan(0);
    expect(view.player.formLabel.length).toBeGreaterThan(0);
  });

  it('passed chapter with page is cleared; without page it only says so', () => {
    const cleared = dictationGameJourneyView(
      profileWith({
        tribulation: 12,
        scriptures: ['chapter-1'],
        ngos: ['ngo-1', 'ngo-12'],
      }),
    );
    expect(cleared.chapters[0]?.status).toBe('cleared');
    expect(cleared.chapters[0]?.boss.defeated).toBe(true);
    expect(cleared.chapters[1]?.status).toBe('current');
    expect(cleared.chapters[1]?.completedTribulations).toBe(3);
    expect(cleared.pagesOpened).toBe(1);
    expect(cleared.ngosOpened).toBe(2);
    expect(cleared.recentNgos.map((ngo) => ngo.tribulation)).toEqual([
      12, 1,
    ]);
    expect(cleared.recentNgos[0]?.text.length).toBeGreaterThan(0);

    const survived = dictationGameJourneyView(
      profileWith({ tribulation: 9 }),
    );
    expect(survived.chapters[0]?.status).toBe('survived');
    expect(survived.chapters[0]?.statusLabel).toBe(
      'Đã qua kiếp nạn · Chưa mở trang',
    );
    expect(survived.chapters[0]?.boss.defeated).toBe(false);
    expect(survived.chapters[1]?.status).toBe('current');
  });

  it('runs pick the quyển in play', () => {
    const view = dictationGameJourneyView(profileWith({ runs: 1 }));
    expect(view.volumeNumber).toBe(2);
    expect(view.runLabel).toBe('Ván 2 · Quyển 2');

    const third = dictationGameJourneyView(profileWith({ runs: 2 }));
    expect(third.volumeNumber).toBe(3);
    expect(third.runLabel).toBe('Ván 3 · Quyển 3');
    expect(third.chapters).toHaveLength(9);
    expect(third.chapters[0]?.status).toBe('current');
  });

  it('completed journey: no current chapter, Linh Sơn line', () => {
    const view = dictationGameJourneyView(
      profileWith({ tribulation: 81, scriptures: ['chapter-9'] }),
    );
    expect(view.complete).toBe(true);
    expect(view.progressLabel).toBe('81/81 kiếp nạn');
    expect(
      view.chapters.every((chapter) => chapter.status !== 'current'),
    ).toBe(true);
    expect(view.player.stateLabel).toContain('Linh Sơn');
  });

  it('companions unlock at their chapter milestones', () => {
    const fresh = dictationGameJourneyView(createDefaultDictationGameProfile(0));
    const milestone = fresh.companions.find(
      (companion) => companion.joinsAfterChapter === 2,
    );
    expect(milestone).toBeDefined();
    expect(milestone?.unlocked).toBe(false);

    const later = dictationGameJourneyView(profileWith({ tribulation: 18 }));
    expect(
      later.companions.find(
        (companion) => companion.joinsAfterChapter === 2,
      )?.unlocked,
    ).toBe(true);
  });

  it('prestige view: eligible only at 81, next run opens the next quyển', () => {
    const mid = dictationGamePrestigeView(
      profileWith({ tribulation: 80 }),
    );
    expect(mid.eligible).toBe(false);

    const done = dictationGamePrestigeView(
      profileWith({
        tribulation: 81,
        scriptures: ['chapter-1', 'q2-ngo-not-a-page'],
        ngos: ['ngo-1', 'q2-ngo-3'],
      }),
    );
    expect(done.eligible).toBe(true);
    expect(done.completedRun).toBe(1);
    expect(done.nextRun).toBe(2);
    expect(done.opensNewVolume).toBe(true);
    expect(done.nextVolumeNumber).toBe(2);
    expect(done.pagesOpened).toBe(1);
    expect(done.totalPages).toBe(27);
    expect(done.ngosOpened).toBe(2);
    expect(done.totalNgos).toBe(243);
    expect(done.finalStatus.complete).toBe(false);
    expect(done.finalStatus.missingChapters).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect(dictationGamePrestigeEyebrow(done)).toBe('Thỉnh Kinh · Quyển 1');
    expect(dictationGamePrestigeSummaryLine(done)).toBe(
      'Ván 1 xong · Cấp 1 · 1/27 trang · 2/243 ngộ',
    );
    expect(dictationGamePrestigeNextLine(done)).toContain('Ván 2 mở');
  });

  it('prestige on the last quyển replays it', () => {
    const view = dictationGamePrestigeView(
      profileWith({ runs: 2, tribulation: 81 }),
    );
    expect(view.opensNewVolume).toBe(false);
    expect(view.nextVolumeNumber).toBe(3);
    expect(dictationGamePrestigeNextLine(view)).toContain('chơi lại Quyển 3');
  });

  it('recent ngộ skips unknown ids and respects the limit', () => {
    const recent = dictationGameJourneyRecentNgos(
      ['bogus-id', 'ngo-1', 'ngo-2', 'ngo-3'],
      2,
    );
    expect(recent.map((ngo) => ngo.tribulation)).toEqual([3, 2]);
    expect(dictationGameJourneyRecentNgos(['ngo-1'], 0)).toEqual([]);
  });
});
