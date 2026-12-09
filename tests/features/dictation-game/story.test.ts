import { describe, expect, it } from 'vitest';

import type { DictationGameHudModel } from '@/features/dictation-game/rules';
import {
  DICTATION_GAME_BOSS_BANNER_MS,
  DICTATION_GAME_BANNER_SETTLE_MS,
  DICTATION_GAME_CHAPTER_BANNER_MS,
  dictationGameBannerDelay,
  dictationGameBannerDuration,
  dictationGameStoryBanner,
  dictationGameStoryState,
} from '@/features/dictation-game/story';
import type { DictationGameReward } from '@/lib/dictation-game';

function hud(overrides: Partial<DictationGameHudModel> = {}): DictationGameHudModel {
  return {
    level: 3,
    xp: 120,
    xpToNextLevel: 200,
    maxLevel: false,
    streak: 4,
    tribulation: 8,
    totalTribulations: 81,
    chapterNumber: 1,
    chapterName: 'Thạch Hầu Xuất Thế',
    complete: false,
    foe: {
      id: 'boss-hon-the-ma-vuong',
      kind: 'boss',
      name: 'Hỗn Thế Ma Vương',
      hp: 96,
    },
    ...overrides,
  };
}

describe('dictation game story state', () => {
  it('reads the upcoming chapter and foe from the HUD', () => {
    expect(dictationGameStoryState(hud())).toEqual({
      chapterNumber: 1,
      chapterName: 'Thạch Hầu Xuất Thế',
      foeId: 'boss-hon-the-ma-vuong',
      foeKind: 'boss',
    });
  });

  it('has no foe state once the journey is complete', () => {
    expect(
      dictationGameStoryState(
        hud({
          complete: true,
          tribulation: 81,
          chapterNumber: 9,
          chapterName: 'Linh Sơn',
          foe: null,
        }),
      ),
    ).toMatchObject({ foeId: null, foeKind: null });
  });
});

describe('dictation game story banners', () => {
  it('does not replay a banner for the first snapshot of a panel session', () => {
    const current = dictationGameStoryState(hud());

    expect(dictationGameStoryBanner(null, current)).toBeNull();
  });

  it('announces a chapter change', () => {
    const previous = dictationGameStoryState(hud());
    const current = dictationGameStoryState(
      hud({
        tribulation: 9,
        chapterNumber: 2,
        chapterName: 'Ngũ Hành Sơn',
        foe: {
          id: 'minion-tieu-yeu-ca-phe',
          kind: 'minion',
          name: 'Tiểu Yêu Cà Phê',
          hp: 64,
        },
      }),
    );

    expect(dictationGameStoryBanner(previous, current)).toEqual({
      kind: 'chapter',
      chapterNumber: 2,
      chapterName: 'Ngũ Hành Sơn',
    });
    expect(DICTATION_GAME_CHAPTER_BANNER_MS).toBe(1500);
  });

  it('announces the boss when the upcoming foe becomes a boss', () => {
    const previous = dictationGameStoryState(
      hud({
        tribulation: 7,
        foe: {
          id: 'minion-tieu-yeu-thong-bao',
          kind: 'minion',
          name: 'Tiểu Yêu Thông Báo',
          hp: 40,
        },
      }),
    );
    const current = dictationGameStoryState(hud());

    expect(dictationGameStoryBanner(previous, current)).toEqual({
      kind: 'boss',
      boss: {
        id: 'boss-hon-the-ma-vuong',
        name: 'Hỗn Thế Ma Vương',
        title: 'Ma Vương Ngày Đầu Đi Làm',
        taunt: 'Ngày đầu đi làm mà đòi làm khỉ đá? Nộp CV trước đã.',
      },
    });
    expect(DICTATION_GAME_BOSS_BANNER_MS).toBe(1200);
    expect(DICTATION_GAME_BANNER_SETTLE_MS).toBe(1500);
  });

  it('announces a different boss when the upcoming boss changes', () => {
    const previous = dictationGameStoryState(hud());
    const current = dictationGameStoryState(
      hud({
        foe: {
          id: 'boss-hac-phong-quai',
          kind: 'boss',
          name: 'Hắc Phong Quái',
          hp: 72,
        },
      }),
    );

    expect(dictationGameStoryBanner(previous, current)).toEqual({
      kind: 'boss',
      boss: {
        id: 'boss-hac-phong-quai',
        name: 'Hắc Phong Quái',
        title: 'Kẻ Bắt Ngươi Để Mai',
        taunt: 'Mai làm cũng được. Nhưng mai nào thì ta không nói.',
      },
    });
  });

  it('drops the boss intro when the boss leaves the stage', () => {
    const previous = dictationGameStoryState(hud());
    const current = dictationGameStoryState(
      hud({
        tribulation: 9,
        chapterNumber: 2,
        chapterName: 'Ngũ Hành Sơn',
        foe: {
          id: 'minion-tieu-yeu-ca-phe',
          kind: 'minion',
          name: 'Tiểu Yêu Cà Phê',
          hp: 64,
        },
      }),
    );

    expect(dictationGameStoryBanner(previous, current)?.kind).toBe('chapter');
  });

  it('prefers the chapter banner when both chapter and foe change', () => {
    const previous = dictationGameStoryState(hud());
    const current = dictationGameStoryState(
      hud({
        chapterNumber: 2,
        chapterName: 'Ngũ Hành Sơn',
        foe: {
          id: 'boss-hac-phong-quai',
          kind: 'boss',
          name: 'Hắc Phong Quái',
          hp: 72,
        },
      }),
    );

    expect(dictationGameStoryBanner(previous, current)?.kind).toBe('chapter');
  });

  it('does not announce a missing boss', () => {
    const previous = dictationGameStoryState(
      hud({
        foe: {
          id: 'minion-tieu-yeu-ca-phe',
          kind: 'minion',
          name: 'Tiểu Yêu Cà Phê',
          hp: 32,
        },
      }),
    );
    const current = dictationGameStoryState(
      hud({
        foe: {
          id: 'boss-missing',
          kind: 'boss',
          name: 'Boss Lạ',
          hp: 32,
        },
      }),
    );

    expect(dictationGameStoryBanner(previous, current)).toBeNull();
  });
});

function rewardWithFoe(kind: 'boss' | 'minion'): DictationGameReward {
  const foe =
    kind === 'boss'
      ? {
          kind: 'boss' as const,
          id: 'boss-hon-the-ma-vuong',
          chapter: 1,
          name: 'Hỗn Thế Ma Vương',
          title: 'Ma Vương Ngày Đầu Đi Làm',
          taunt: 'Ngày đầu đi làm mà đòi làm khỉ đá? Nộp CV trước đã.',
        }
      : {
          kind: 'minion' as const,
          id: 'minion-tieu-yeu-ca-phe',
          name: 'Tiểu Yêu Cà Phê',
          title: 'Quái Vật Thức Khuya',
        };

  return {
    baseXp: 0,
    xpDelta: 0,
    perfect: false,
    accuracy: 0.5,
    streak: 0,
    bestStreak: 0,
    levelsGained: 0,
    levelsLost: 0,
    tribulation: 9,
    chapter: 1,
    battle: {
      foe,
      turn: 'player',
      damage: 0,
      hp: 0,
      defeated: false,
    },
    bossDefeated: false,
  };
}

describe('dictation game banner timing', () => {
  const chapterMoment = {
    kind: 'chapter' as const,
    chapterNumber: 2,
    chapterName: 'Ngũ Hành Sơn',
  };
  const bossMoment = {
    kind: 'boss' as const,
    boss: {
      id: 'boss-hon-the-ma-vuong',
      name: 'Hỗn Thế Ma Vương',
      title: 'Ma Vương Ngày Đầu Đi Làm',
      taunt: 'Ngày đầu đi làm mà đòi làm khỉ đá? Nộp CV trước đã.',
    },
  };

  it('keeps the chapter banner 1.5s and the boss intro 1.2s', () => {
    expect(dictationGameBannerDuration(chapterMoment)).toBe(1500);
    expect(dictationGameBannerDuration(bossMoment)).toBe(1200);
  });

  it('delays the boss intro until the previous attack settles', () => {
    expect(dictationGameBannerDelay(bossMoment, rewardWithFoe('minion'))).toBe(
      DICTATION_GAME_BANNER_SETTLE_MS,
    );
  });

  it('delays the chapter banner after any boss fight, won or lost', () => {
    expect(dictationGameBannerDelay(chapterMoment, rewardWithFoe('boss'))).toBe(
      DICTATION_GAME_BANNER_SETTLE_MS,
    );
  });

  it('shows a chapter banner immediately after a non-boss check', () => {
    expect(dictationGameBannerDelay(chapterMoment, rewardWithFoe('minion'))).toBe(
      0,
    );
    expect(dictationGameBannerDelay(chapterMoment, null)).toBe(0);
  });
});
