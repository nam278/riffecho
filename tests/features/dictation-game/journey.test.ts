import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_COMPANION_FROM_START_LABEL,
  DICTATION_GAME_JOURNEY_CHAPTER_CLEARED_LABEL,
  DICTATION_GAME_JOURNEY_CHAPTER_SURVIVED_LABEL,
  DICTATION_GAME_JOURNEY_CHAPTER_UPCOMING_LABEL,
  dictationGameCompanionJoinLabel,
  dictationGameCompanionsHint,
} from '@/features/dictation-game/copy';
import {
  dictationGameJourneyRecentNgos,
  dictationGameJourneyView,
  dictationGamePrestigeView,
} from '@/features/dictation-game/journey';
import {
  DICTATION_GAME_CHAPTERS,
  DICTATION_GAME_VOLUMES,
  DICTATION_GAME_VOLUME_2,
  DICTATION_GAME_VOLUME_3,
  createDefaultDictationGameProfile,
  type DictationGameJourney,
  type DictationGameProfile,
} from '@/lib/dictation-game';

const NOW = Date.UTC(2026, 11, 9);

/** Chapter pages and ngộ lines over every shipped quyển. */
const TOTAL_PAGES = DICTATION_GAME_VOLUMES.reduce(
  (sum, volume) => sum + volume.scriptures.length,
  0,
);
const TOTAL_NGOS = DICTATION_GAME_VOLUMES.reduce(
  (sum, volume) => sum + volume.ngos.length,
  0,
);

type ProfileOverrides = Omit<Partial<DictationGameProfile>, 'journey'> & {
  journey?: Partial<DictationGameJourney>;
};

function profileAt(
  tribulation: number,
  overrides: ProfileOverrides = {},
): DictationGameProfile {
  const base = createDefaultDictationGameProfile(NOW);
  return {
    ...base,
    ...overrides,
    journey: { ...base.journey, ...overrides.journey, tribulation },
  };
}

describe('journey drawer map', () => {
  it('shows the protagonist card with the current chapter and form', () => {
    expect(dictationGameJourneyView(profileAt(0)).player).toEqual({
      name: 'Tôn Ngộ Không',
      form: 'stone',
      formLabel: 'Thạch Hầu',
      stateLabel: 'Đang ở chặng 1 · 0/81 kiếp nạn',
    });

    const mid = dictationGameJourneyView(profileAt(12)).player;
    expect(mid.stateLabel).toBe('Đang ở chặng 2 · 12/81 kiếp nạn');
    expect(mid.form).toBe('monkey');
    expect(mid.formLabel).toBe('Mỹ Hầu Vương');

    const complete = dictationGameJourneyView(profileAt(81)).player;
    expect(complete.stateLabel).toContain('Linh Sơn');
    expect(complete.form).toBe('buddha');
    expect(complete.formLabel).toBe('Đấu Chiến Thắng Phật');
  });

  it('lists all nine chapters in journey order before the first check', () => {
    const view = dictationGameJourneyView(profileAt(0));

    expect(view.chapters.map((chapter) => chapter.name)).toEqual(
      DICTATION_GAME_CHAPTERS.map((chapter) => chapter.name),
    );
    expect(view.chapters).toHaveLength(9);
    expect(view.chapters[0]!).toMatchObject({
      number: 1,
      name: 'Thạch Hầu Xuất Thế',
      theme: 'Ma mới công sở: thử việc, làm quen, nhóm chat công ty',
      status: 'current',
      statusLabel: 'Đang ở chặng này · 0/9 kiếp nạn',
      completedTribulations: 0,
      totalTribulations: 9,
      scriptureOpened: false,
    });
    expect(view.chapters[0]!.boss).toMatchObject({
      id: 'boss-hon-the-ma-vuong',
      name: 'Hỗn Thế Ma Vương',
      title: 'Ma Vương Thử Việc',
      defeated: false,
    });
    expect(
      view.chapters.slice(1).every((chapter) => chapter.status === 'upcoming'),
    ).toBe(true);
    expect(view.chapters[1]!.statusLabel).toBe(
      DICTATION_GAME_JOURNEY_CHAPTER_UPCOMING_LABEL,
    );
  });

  it('lists the latest opened ngộ lines newest first and skips bad ids', () => {
    const view = dictationGameJourneyView(
      profileAt(12, {
        journey: {
          ngos: ['ngo-1', 'ngo-2', 'ngo-12', 'ngo-99', 'bad'],
        },
      }),
    );

    expect(view.recentNgos.map((ngo) => ngo.tribulation)).toEqual([12, 2, 1]);
    expect(view.recentNgos[0]!.id).toBe('ngo-12');
    expect(view.recentNgos[0]!.text.length).toBeGreaterThan(0);
    expect(dictationGameJourneyRecentNgos([], 4)).toEqual([]);
    expect(dictationGameJourneyRecentNgos(['bad'], 4)).toEqual([]);
    expect(
      dictationGameJourneyRecentNgos(['ngo-1', 'ngo-2', 'ngo-3'], 2).map(
        (ngo) => ngo.tribulation,
      ),
    ).toEqual([3, 2]);
  });

  it('moves the current position after every ninth tribulation', () => {
    const view = dictationGameJourneyView(
      profileAt(9, { journey: { scriptures: ['chapter-1'] } }),
    );

    expect(view.chapters[0]!).toMatchObject({
      status: 'cleared',
      statusLabel: DICTATION_GAME_JOURNEY_CHAPTER_CLEARED_LABEL,
      completedTribulations: 9,
      scriptureOpened: true,
    });
    expect(view.chapters[1]!).toMatchObject({
      status: 'current',
      statusLabel: 'Đang ở chặng này · 0/9 kiếp nạn',
      completedTribulations: 0,
      scriptureOpened: false,
    });
    expect(view.chapters[2]!.status).toBe('upcoming');
  });

  it('distinguishes a passed tribulation from a fallen boss', () => {
    const cleared = dictationGameJourneyView(
      profileAt(9, { journey: { scriptures: ['chapter-1'] } }),
    );
    const survived = dictationGameJourneyView(profileAt(9));

    expect(cleared.chapters[0]!.boss.defeated).toBe(true);
    expect(survived.chapters[0]).toMatchObject({
      status: 'survived',
      statusLabel: DICTATION_GAME_JOURNEY_CHAPTER_SURVIVED_LABEL,
      scriptureOpened: false,
    });
    expect(survived.chapters[0]!.boss.defeated).toBe(false);
    // The boss cannot outlive its chapter any more: only the page is missing.
    expect(survived.chapters[0]!.statusLabel).toBe(
      'Đã qua kiếp nạn · Chưa mở trang',
    );
  });

  it('keeps pages collected in earlier runs without marking the chapter passed', () => {
    // Runs past the last volume replay Quyển 3; its pages from the run that
    // first played it stay opened.
    const view = dictationGameJourneyView(
      profileAt(0, {
        journey: { runs: 3, scriptures: ['q3-chapter-1', 'q3-final'] },
      }),
    );

    expect(view.chapters[0]!).toMatchObject({
      status: 'current',
      scriptureOpened: true,
    });
    expect(view.chapters[0]!.boss.defeated).toBe(true);
    expect(view.chapters[1]!.scriptureOpened).toBe(false);
  });

  it('marks every chapter passed at 81 and exposes prestige eligibility', () => {
    const view = dictationGameJourneyView(
      profileAt(81, {
        journey: {
          runs: 2,
          scriptures: ['q3-chapter-1'],
          ngos: ['q3-ngo-1'],
        },
      }),
    );

    expect(view.complete).toBe(true);
    expect(view.prestigeEligible).toBe(true);
    expect(
      view.chapters.every(
        (chapter) =>
          chapter.status !== 'current' && chapter.completedTribulations === 9,
      ),
    ).toBe(true);
    expect(view.chapters[0]!.status).toBe('cleared');
    expect(view.chapters[8]!.status).toBe('survived');
    expect(view.progressLabel).toBe('81/81 kiếp nạn');
  });

  it('counts completed tribulations inside the current chapter', () => {
    const view = dictationGameJourneyView(profileAt(14));

    expect(view.chapters[0]!.completedTribulations).toBe(9);
    expect(view.chapters[1]!).toMatchObject({
      status: 'current',
      completedTribulations: 5,
      statusLabel: 'Đang ở chặng này · 5/9 kiếp nạn',
    });
    expect(view.chapters[2]!.completedTribulations).toBe(0);
  });

  it('reports progress, the current run and kept level stats', () => {
    const view = dictationGameJourneyView(
      profileAt(14, {
        level: 4,
        xp: 90,
        streak: 3,
        bestStreak: 7,
        journey: { runs: 2 },
      }),
    );

    expect(view).toMatchObject({
      level: 4,
      xp: 90,
      xpToNextLevel: 250,
      maxLevel: false,
      streak: 3,
      bestStreak: 7,
      tribulation: 14,
      totalTribulations: 81,
      runs: 2,
      runLabel: 'Ván 3 · Quyển 3',
      volumeNumber: 3,
      progressLabel: '14/81 kiếp nạn',
      complete: false,
      prestigeEligible: false,
      pagesOpened: 0,
      totalPages: 9,
      ngosOpened: 0,
      totalNgos: 81,
    });
  });

  it('labels a first-run map as Quyển 1', () => {
    const view = dictationGameJourneyView(profileAt(0));

    expect(view.runLabel).toBe('Ván 1 · Quyển 1');
    expect(view.volumeNumber).toBe(1);
    expect(view.volumeName).toBe('Quyển 1');
  });

  it('unlocks companions on the boss tribulation that clears their chapter', () => {
    const view = dictationGameJourneyView(profileAt(27));

    expect(
      view.companions.map((companion) => [
        companion.name,
        companion.unlocked,
      ]),
    ).toEqual([
      ['Đường Tăng', true],
      ['Bạch Long Mã', true],
      ['Trư Bát Giới', true],
      ['Sa Tăng', false],
    ]);
    expect(view.companions[0]!.joinLabel).toBe(
      DICTATION_GAME_COMPANION_FROM_START_LABEL,
    );
    expect(view.companions[3]!.joinLabel).toBe('Gia nhập sau chặng 4');
    expect(view.companions[3]!.beat).toBe(
      'Đánh xong chặng 4, Sa Tăng gia nhập.',
    );
  });

  it('attaches the companion beat to the chapter that brings them in', () => {
    const view = dictationGameJourneyView(profileAt(0));

    expect(view.chapters[0]!.companion?.name).toBe('Đường Tăng');
    expect(view.chapters[0]!.companion?.unlocked).toBe(true);
    expect(view.chapters[1]!.companion?.name).toBe('Bạch Long Mã');
    expect(view.chapters[1]!.companion?.unlocked).toBe(false);
    expect(view.chapters[2]!.companion?.name).toBe('Trư Bát Giới');
    expect(view.chapters[3]!.companion?.name).toBe('Sa Tăng');
    expect(view.chapters[4]!.companion).toBeNull();
  });

  it('labels companions joining at or before the start', () => {
    expect(dictationGameCompanionJoinLabel(0)).toBe(
      DICTATION_GAME_COMPANION_FROM_START_LABEL,
    );
    expect(dictationGameCompanionJoinLabel(2)).toBe(
      'Gia nhập sau chặng 2',
    );
  });
});

describe('prestige view model', () => {
  it('is not eligible before tribulation 81', () => {
    const view = dictationGamePrestigeView(profileAt(80));

    expect(view.eligible).toBe(false);
    expect(view.runs).toBe(0);
    expect(view.completedRun).toBe(1);
    expect(view.nextRun).toBe(2);
  });

  it('summarises kept level, XP, streak, collections and missing pages at 81', () => {
    const view = dictationGamePrestigeView(
      profileAt(81, {
        level: 12,
        xp: 120,
        streak: 3,
        bestStreak: 8,
        totalSentences: 81,
        totalPerfect: 20,
        journey: {
          runs: 0,
          scriptures: ['chapter-1', 'chapter-2', 'final'],
          ngos: ['ngo-1', 'ngo-81'],
        },
      }),
    );

    expect(view).toMatchObject({
      eligible: true,
      runs: 0,
      completedRun: 1,
      nextRun: 2,
      level: 12,
      xp: 120,
      xpToNextLevel: 650,
      maxLevel: false,
      streak: 3,
      bestStreak: 8,
      totalSentences: 81,
      totalPerfect: 20,
      // Every quyển counts: two Quyển 1 pages and ngộ over the whole collection.
      pagesOpened: 2,
      totalPages: TOTAL_PAGES,
      ngosOpened: 2,
      totalNgos: TOTAL_NGOS,
    });
    expect(view.finalStatus.complete).toBe(false);
    expect(view.finalStatus.missingChapters).toEqual([
      3, 4, 5, 6, 7, 8, 9,
    ]);
  });

  it('marks the collection complete when all nine pages are stored', () => {
    const view = dictationGamePrestigeView(
      profileAt(81, {
        journey: {
          scriptures: Array.from(
            { length: 9 },
            (_, index) => `chapter-${index + 1}`,
          ),
        },
      }),
    );

    expect(view.finalStatus.complete).toBe(true);
    expect(view.pagesOpened).toBe(9);
    expect(view.finalStatus.missingChapters).toEqual([]);
  });
});

describe('journey drawer on Quyển 2', () => {
  const secondRun = profileAt(18, {
    journey: {
      runs: 1,
      // Quyển 1 pages from the first run must not clear Quyển 2 chapters.
      scriptures: ['chapter-1', 'chapter-2', 'final', 'q2-chapter-2'],
      ngos: ['ngo-1', 'q2-ngo-1'],
    },
  });

  it("maps chapters, bosses and pages from the run's volume", () => {
    const view = dictationGameJourneyView(secondRun);

    expect(view.chapters[0]).toMatchObject({
      name: 'Bình Đỉnh Sơn',
      status: 'survived',
      scriptureId: 'q2-chapter-1',
      scriptureOpened: false,
      boss: {
        id: 'boss-kim-giac-ngan-giac',
        name: 'Kim Giác & Ngân Giác',
        defeated: false,
      },
    });
    expect(view.chapters[1]).toMatchObject({
      status: 'cleared',
      scriptureId: 'q2-chapter-2',
      scriptureOpened: true,
    });
    expect(view.volumeName).toBe('Quyển 2 · Hậu Thỉnh Kinh');
    expect(view.pagesOpened).toBe(1);
    expect(view.ngosOpened).toBe(1);
    expect(view.recentNgos.map((ngo) => [ngo.id, ngo.volumeNumber])).toEqual([
      ['q2-ngo-1', 2],
      ['ngo-1', 1],
    ]);
    expect(view.recentNgos[0]!.text).toBe(
      DICTATION_GAME_VOLUME_2.ngos[0]!.text,
    );
  });

  it('has all four companions from tribulation 0', () => {
    const view = dictationGameJourneyView(
      profileAt(0, { journey: { runs: 1 } }),
    );

    expect(view.companions).toHaveLength(4);
    expect(view.companions.every((companion) => companion.unlocked)).toBe(
      true,
    );
    expect(
      dictationGameJourneyView(profileAt(0)).companions.filter(
        (companion) => companion.unlocked,
      ),
    ).toHaveLength(1);
  });

  it('describes the companions as already travelling with the player', () => {
    const view = dictationGameJourneyView(
      profileAt(0, { journey: { runs: 1 } }),
    );

    expect(view.companionsHint).toBe(dictationGameCompanionsHint(DICTATION_GAME_VOLUME_2));
    expect(view.companions.every((c) => c.joinLabel === 'Đi cùng từ đầu')).toBe(
      true,
    );
  });

  it('counts pages and ngộ over every quyển on the Thỉnh Kinh card', () => {
    const view = dictationGamePrestigeView(secondRun);

    // chapter-1, chapter-2, q2-chapter-2 are chapter pages; `final` is not.
    expect(view.pagesOpened).toBe(3);
    expect(view.totalPages).toBe(TOTAL_PAGES);
    expect(view.ngosOpened).toBe(2);
    expect(view.totalNgos).toBe(TOTAL_NGOS);
    // The missing-page line is still the run's own quyển.
    expect(view.finalStatus.volume).toBe(2);
    expect(view.finalStatus.missingScriptureIds[0]).toBe('q2-chapter-1');
  });

  it('points the first Thỉnh Kinh at Quyển 2 and the second at Quyển 3', () => {
    const first = dictationGamePrestigeView(
      profileAt(81, { journey: { runs: 0 } }),
    );
    expect(first).toMatchObject({
      volumeNumber: 1,
      completedRun: 1,
      nextRun: 2,
      nextVolumeNumber: 2,
      nextVolumeName: 'Quyển 2 · Hậu Thỉnh Kinh',
      opensNewVolume: true,
    });

    const second = dictationGamePrestigeView(
      profileAt(81, { journey: { runs: 1 } }),
    );
    expect(second).toMatchObject({
      volumeNumber: 2,
      completedRun: 2,
      nextRun: 3,
      nextVolumeNumber: 3,
      nextVolumeName: 'Quyển 3 · Truyền Kinh',
      opensNewVolume: true,
    });
  });
});

describe('journey drawer on Quyển 3', () => {
  const thirdRun = profileAt(18, {
    journey: {
      runs: 2,
      // Earlier quyển pages must not clear Quyển 3 chapters.
      scriptures: ['chapter-1', 'q2-chapter-1', 'q2-final', 'q3-chapter-2'],
      ngos: ['ngo-1', 'q2-ngo-1', 'q3-ngo-1'],
    },
  });

  it("maps chapters, bosses and pages from the run's volume", () => {
    const view = dictationGameJourneyView(thirdRun);

    expect(view.volumeNumber).toBe(3);
    expect(view.runLabel).toBe('Ván 3 · Quyển 3');
    expect(view.volumeName).toBe('Quyển 3 · Truyền Kinh');
    expect(view.chapters[0]).toMatchObject({
      name: 'Hoàng Phong Lĩnh',
      status: 'survived',
      scriptureId: 'q3-chapter-1',
      scriptureOpened: false,
      boss: {
        id: 'boss-hoang-phong-quai',
        name: 'Hoàng Phong Quái',
        defeated: false,
      },
    });
    expect(view.chapters[1]).toMatchObject({
      status: 'cleared',
      scriptureId: 'q3-chapter-2',
      scriptureOpened: true,
    });
    expect(view.pagesOpened).toBe(1);
    expect(view.ngosOpened).toBe(1);
    expect(view.recentNgos.map((ngo) => [ngo.id, ngo.volumeNumber])).toEqual([
      ['q3-ngo-1', 3],
      ['q2-ngo-1', 2],
      ['ngo-1', 1],
    ]);
    expect(view.recentNgos[0]!.text).toBe(
      DICTATION_GAME_VOLUME_3.ngos[0]!.text,
    );
  });

  it('has all four companions with their Quyển 3 titles from tribulation 0', () => {
    const view = dictationGameJourneyView(
      profileAt(0, { journey: { runs: 2 } }),
    );

    expect(view.companions.every((companion) => companion.unlocked)).toBe(true);
    expect(view.companions.map((companion) => companion.title)).toEqual(
      DICTATION_GAME_VOLUME_3.companions.map((companion) => companion.title),
    );
    expect(view.companionsHint).toBe(
      dictationGameCompanionsHint(DICTATION_GAME_VOLUME_3),
    );
  });

  it('counts pages and ngộ over all three quyển on the Thỉnh Kinh card', () => {
    const view = dictationGamePrestigeView(thirdRun);

    // chapter-1, q2-chapter-1 and q3-chapter-2 are chapter pages.
    expect(view.pagesOpened).toBe(3);
    expect(view.totalPages).toBe(TOTAL_PAGES);
    expect(view.ngosOpened).toBe(3);
    expect(view.totalNgos).toBe(TOTAL_NGOS);
    expect(view.finalStatus.volume).toBe(3);
    expect(view.finalStatus.missingScriptureIds[0]).toBe('q3-chapter-1');
  });

  it('replays Quyển 3 on the last Thỉnh Kinh and every one after it', () => {
    for (const runs of [2, 3, 7]) {
      expect(
        dictationGamePrestigeView(profileAt(81, { journey: { runs } })),
      ).toMatchObject({
        volumeNumber: 3,
        completedRun: runs + 1,
        nextRun: runs + 2,
        nextVolumeNumber: 3,
        nextVolumeName: 'Quyển 3 · Truyền Kinh',
        opensNewVolume: false,
      });
    }
  });
});
