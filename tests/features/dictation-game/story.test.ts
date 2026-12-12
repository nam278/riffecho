import { describe, expect, it } from 'vitest';

import type { DictationGameHudModel } from '@/features/dictation-game/rules';
import {
  DICTATION_GAME_BOSS_BANNER_MS,
  DICTATION_GAME_BANNER_SETTLE_MS,
  DICTATION_GAME_CHAPTER_BANNER_MS,
  dictationGameBannerDuration,
  dictationGameStoryBanner,
  dictationGameStoryState,
} from '@/features/dictation-game/story';

function hud(overrides: Partial<DictationGameHudModel> = {}): DictationGameHudModel {
  return {
    level: 3,
    xp: 120,
    xpToNextLevel: 200,
    maxLevel: false,
    streak: 4,
    tribulation: 8,
    totalTribulations: 81,
    volumeNumber: 1,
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
      volumeNumber: 1,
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
      volumeNumber: 1,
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
      volumeNumber: 1,
      chapterNumber: 1,
      boss: {
        id: 'boss-hon-the-ma-vuong',
        name: 'Hỗn Thế Ma Vương',
        title: 'Ma Vương Thử Việc',
        taunt: 'Thử việc lương 85%, nhiệt huyết phải 100%. Còn thắc mắc gì không em?',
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
      volumeNumber: 1,
      chapterNumber: 1,
      boss: {
        id: 'boss-hac-phong-quai',
        name: 'Hắc Phong Quái',
        title: 'Kẻ Bắt Ngươi Để Mai',
        taunt: 'Gấp gì, để mai tính. Mai nào thì... để mai tính tiếp.',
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

describe('dictation game banner timing', () => {
  const chapterMoment = {
    kind: 'chapter' as const,
    volumeNumber: 1,
    chapterNumber: 2,
    chapterName: 'Ngũ Hành Sơn',
  };
  const bossMoment = {
    kind: 'boss' as const,
    volumeNumber: 1,
    chapterNumber: 1,
    boss: {
      id: 'boss-hon-the-ma-vuong',
      name: 'Hỗn Thế Ma Vương',
      title: 'Ma Vương Thử Việc',
      taunt: 'Thử việc lương 85%, nhiệt huyết phải 100%. Còn thắc mắc gì không em?',
    },
  };

  it('keeps the chapter banner 1.5s and the boss intro 1.2s', () => {
    expect(dictationGameBannerDuration(chapterMoment)).toBe(1500);
    expect(dictationGameBannerDuration(bossMoment)).toBe(1200);
  });
});

describe('dictation game story banners across quyển', () => {
  const quyen2Boss = {
    id: 'boss-kim-giac-ngan-giac',
    kind: 'boss' as const,
    name: 'Kim Giác & Ngân Giác',
    hp: 96,
  };

  it('announces the new quyển when a Thỉnh Kinh lands on the same chapter number', () => {
    const previous = dictationGameStoryState(
      hud({ chapterNumber: 1, chapterName: 'Thạch Hầu Xuất Thế' }),
    );
    const current = dictationGameStoryState(
      hud({
        volumeNumber: 2,
        tribulation: 0,
        chapterNumber: 1,
        chapterName: 'Bình Đỉnh Sơn',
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
      volumeNumber: 2,
      chapterNumber: 1,
      chapterName: 'Bình Đỉnh Sơn',
    });
  });

  it('names the quyển and chapter on a Quyển 2 boss intro', () => {
    const previous = dictationGameStoryState(
      hud({
        volumeNumber: 2,
        chapterName: 'Bình Đỉnh Sơn',
        foe: {
          id: 'minion-tieu-yeu-thong-bao',
          kind: 'minion',
          name: 'Tiểu Yêu Thông Báo',
          hp: 40,
        },
      }),
    );
    const current = dictationGameStoryState(
      hud({
        volumeNumber: 2,
        chapterName: 'Bình Đỉnh Sơn',
        foe: quyen2Boss,
      }),
    );

    expect(dictationGameStoryBanner(previous, current)).toMatchObject({
      kind: 'boss',
      volumeNumber: 2,
      chapterNumber: 1,
      boss: { id: 'boss-kim-giac-ngan-giac', name: 'Kim Giác & Ngân Giác' },
    });
  });
  it('announces Quyển 3 when a Thỉnh Kinh lands on the same chapter number', () => {
    const previous = dictationGameStoryState(
      hud({
        volumeNumber: 2,
        chapterNumber: 1,
        chapterName: 'Bình Đỉnh Sơn',
      }),
    );
    const current = dictationGameStoryState(
      hud({
        volumeNumber: 3,
        chapterNumber: 1,
        chapterName: 'Hoàng Phong Lĩnh',
      }),
    );

    expect(dictationGameStoryBanner(previous, current)).toEqual({
      kind: 'chapter',
      volumeNumber: 3,
      chapterNumber: 1,
      chapterName: 'Hoàng Phong Lĩnh',
    });
  });

  it('names the quyển and chapter on a Quyển 3 boss intro', () => {
    const minion = {
      id: 'minion-tieu-yeu-thong-bao',
      kind: 'minion' as const,
      name: 'Tiểu Yêu Thông Báo',
      hp: 40,
    };
    const previous = dictationGameStoryState(
      hud({ volumeNumber: 3, chapterName: 'Hoàng Phong Lĩnh', foe: minion }),
    );
    const current = dictationGameStoryState(
      hud({
        volumeNumber: 3,
        chapterName: 'Hoàng Phong Lĩnh',
        foe: {
          id: 'boss-hoang-phong-quai',
          kind: 'boss' as const,
          name: 'Hoàng Phong Quái',
          hp: 96,
        },
      }),
    );

    expect(dictationGameStoryBanner(previous, current)).toMatchObject({
      kind: 'boss',
      volumeNumber: 3,
      chapterNumber: 1,
      boss: { id: 'boss-hoang-phong-quai', name: 'Hoàng Phong Quái' },
    });
  });
});
