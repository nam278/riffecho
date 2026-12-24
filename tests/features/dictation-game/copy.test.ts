import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_JOURNEY_DESCRIPTION,
  DICTATION_GAME_JOURNEY_LIBRARY_OPEN,
  DICTATION_GAME_JOURNEY_TITLE,
  DICTATION_GAME_LIBRARY_DESCRIPTION,
  DICTATION_GAME_LIBRARY_EMPTY,
  DICTATION_GAME_LIBRARY_EMPTY_VOLUME,
  DICTATION_GAME_LIBRARY_SETTINGS_HINT,
  DICTATION_GAME_PRESTIGE_ACTION,
  DICTATION_GAME_PRESTIGE_TITLE,
  DICTATION_GAME_RESET_ACTION,
  DICTATION_GAME_RESET_CANCEL,
  DICTATION_GAME_RESET_CONFIRM,
  DICTATION_GAME_RESET_DESCRIPTION,
  DICTATION_GAME_RESET_TITLE,
  DICTATION_GAME_RESET_TOAST,
  DICTATION_GAME_SCRIPTURE_CLOSE_LABEL,
  DICTATION_GAME_SETTINGS_HINT,
  DICTATION_GAME_SETTINGS_LABEL,
  DICTATION_GAME_STAMP,
  dictationGameBossBannerLabel,
  dictationGameChapterLine,
  dictationGameChapterHeading,
  dictationGameJourneyNgoStatLabel,
  dictationGamePrestigeMissingLine,
  dictationGameCompanionsHint,
  dictationGameJourneyMapLabel,
  dictationGamePrestigeEyebrow,
  dictationGamePrestigeNextLine,
  dictationGameRunLabel,
  dictationGameFinalProgressLabel,
  dictationGameFinalStatusForPage,
  dictationGameFinalStatusLine,
  dictationGameFoeKindLabel,
  dictationGameJourneyNgoLabel,
  dictationGameNgoLine,
  dictationGamePrestigeStartedLine,
  dictationGamePrestigeSummaryLine,
  dictationGameRewardLine,
  dictationGameScriptureProgress,
  dictationGameScriptureSaveNote,
  dictationGameScriptureStamp,
} from '@/features/dictation-game/copy';
import { dictationGamePrestigeView } from '@/features/dictation-game/journey';
import {
  createDefaultDictationGameProfile,
  type DictationGameProfile,
} from '@/lib/dictation-game';
import {
  DICTATION_GAME_VOLUME_1,
  DICTATION_GAME_VOLUME_2,
  DICTATION_GAME_VOLUME_3,
  dictationGameFinalStatus,
  dictationGameScripturePage,
  type DictationGameBattle,
  type DictationGameReward,
} from '@/lib/dictation-game';

const VOLUME_1 = DICTATION_GAME_VOLUME_1;
const VOLUME_2 = DICTATION_GAME_VOLUME_2;
const VOLUME_3 = DICTATION_GAME_VOLUME_3;

const BOSS = {
  kind: 'boss' as const,
  id: 'boss-hon-the-ma-vuong',
  chapter: 1,
  name: 'Hỗn Thế Ma Vương',
  title: 'Ma Vương Thử Việc',
  taunt: 'Thử việc lương 85%, nhiệt huyết phải 100%. Còn thắc mắc gì không em?',
};

function battle(
  overrides: Partial<DictationGameBattle> = {},
): DictationGameBattle {
  return {
    foe: {
      kind: 'minion',
      id: 'minion-tieu-yeu-ca-phe',
      name: 'Tiểu Yêu Cà Phê',
      title: 'Quái Vật Thức Khuya',
    },
    outcome: 'defeated',
    boss: null,
    ...overrides,
  };
}

function bossBattle(damage: number, hpAfter: number): DictationGameBattle {
  return {
    foe: BOSS,
    outcome: hpAfter === 0 ? 'defeated' : 'hit',
    boss: {
      damage,
      multiplier: 1,
      hpBefore: hpAfter + damage,
      hpAfter,
      hpMax: 300,
    },
  };
}

function reward(
  overrides: Partial<DictationGameReward> = {},
): DictationGameReward {
  return {
    baseXp: 12,
    xpDelta: 12,
    perfect: false,
    accuracy: 0.6,
    comboBefore: 0,
    streak: 0,
    bestStreak: 0,
    levelsGained: 0,
    tribulation: 1,
    chapter: 1,
    battle: battle(),
    bossDefeated: false,
    ngoId: 'ngo-1',
    scriptureId: null,
    card: null,
    rage: { before: 0, after: 9, gained: 9, spent: 0 },
    skill: null,
    quests: [],
    ...overrides,
  };
}

describe('dictation game settings copy', () => {
  it('labels the shared game toggle and says the profile survives', () => {
    expect(DICTATION_GAME_SETTINGS_LABEL).toBe('Game Nghe chép');
    expect(DICTATION_GAME_SETTINGS_HINT).toContain('Tây Du Ký');
    expect(DICTATION_GAME_SETTINGS_HINT).toContain('hồ sơ');
    expect(DICTATION_GAME_SETTINGS_HINT).toContain('boss');
    // A boss takes several sentences: one sentence is not one kiếp nạn.
    expect(DICTATION_GAME_SETTINGS_HINT).not.toContain('Mỗi câu chép là');
  });
});

describe('dictation game ngộ line', () => {
  it('shows a new ngộ line and hides old or missing ones', () => {
    expect(dictationGameNgoLine(reward())).toMatch(/^Ngộ: /);
    expect(dictationGameNgoLine(reward({ ngoId: null }))).toBeNull();
    expect(dictationGameNgoLine(null)).toBeNull();
    expect(dictationGameJourneyNgoStatLabel(2)).toBe('Ngộ Q2');
    expect(dictationGameJourneyNgoLabel(12)).toBe('Ngộ #12');
    expect(dictationGameJourneyNgoLabel(12, 2)).toBe('Quyển 2 · Ngộ #12');
  });

  it('shows a new Quyển 2 and Quyển 3 ngộ line from its own volume', () => {
    expect(dictationGameNgoLine(reward({ ngoId: 'q2-ngo-1' }))).toBe(
      `Ngộ: ${DICTATION_GAME_VOLUME_2.ngos[0]!.text}`,
    );
    expect(dictationGameNgoLine(reward({ ngoId: 'q3-ngo-1' }))).toBe(
      `Ngộ: ${DICTATION_GAME_VOLUME_3.ngos[0]!.text}`,
    );
    expect(dictationGameNgoLine(reward({ ngoId: 'q4-ngo-1' }))).toBeNull();
    expect(dictationGameJourneyNgoStatLabel(3)).toBe('Ngộ Q3');
    expect(dictationGameJourneyNgoLabel(12, 3)).toBe('Quyển 3 · Ngộ #12');
  });
});

describe('dictation game reward line', () => {
  it('formats a perfect boss defeat', () => {
    const line = dictationGameRewardLine(
      reward({
        xpDelta: 230,
        perfect: true,
        tribulation: 9,
        battle: bossBattle(88, 0),
        bossDefeated: true,
      }),
    );

    expect(line).toBe('+230 XP · Hoàn hảo · Hạ gục Hỗn Thế Ma Vương!');
  });

  it('says how much HP a standing boss lost and keeps', () => {
    const line = dictationGameRewardLine(
      reward({ xpDelta: 40, accuracy: 0.4, battle: bossBattle(40, 260) }),
    );

    expect(line).toBe('+40 XP · Hỗn Thế Ma Vương mất 40 HP, còn 260');
  });

  it('formats a beaten and a fleeing minion', () => {
    expect(dictationGameRewardLine(reward())).toBe(
      '+12 XP · Tiểu Yêu Cà Phê gục',
    );
    expect(
      dictationGameRewardLine(
        reward({ xpDelta: 0, battle: battle({ outcome: 'fled' }) }),
      ),
    ).toBe('+0 XP · Tiểu Yêu Cà Phê chạy mất');
  });

  it('never announces a counterattack or lost XP', () => {
    for (const outcome of [bossBattle(20, 280), battle({ outcome: 'fled' })]) {
      const line = dictationGameRewardLine(
        reward({ xpDelta: 0, accuracy: 0, battle: outcome }),
      );

      expect(line).not.toMatch(/phản đòn|cầm hoà|còn sống|-\d+ XP|tụt|mất cấp/);
    }
  });

  it('says when a daily quest paid into the XP', () => {
    expect(
      dictationGameRewardLine(reward({ xpDelta: 62, quests: ['combo'] })),
    ).toBe('+62 XP · Tiểu Yêu Cà Phê gục · xong nhiệm vụ ngày');
  });

  it('keeps a completed-journey reward line without a battle', () => {
    expect(
      dictationGameRewardLine(
        reward({
          xpDelta: 20,
          battle: null,
          tribulation: 81,
          chapter: 9,
        }),
      ),
    ).toBe('+20 XP');
  });

  it('adds a level-up marker', () => {
    expect(
      dictationGameRewardLine(reward({ xpDelta: 160, levelsGained: 1 })),
    ).toContain('lên cấp!');
  });
});

describe('dictation game scripture dialog copy', () => {
  it('labels the save state and the close action honestly', () => {
    expect(dictationGameScriptureSaveNote('saving')).toContain('Đang lưu');
    expect(dictationGameScriptureSaveNote('saved')).toBe(
      'Đã lưu vào Tàng Kinh Các',
    );
    expect(dictationGameScriptureSaveNote('error')).toContain('Chưa lưu');
    expect(dictationGameScriptureSaveNote('idle')).toContain('Sẽ lưu');
    expect(DICTATION_GAME_SCRIPTURE_CLOSE_LABEL).toBe('Đóng');
  });

  it('stamps a chapter page and the final page', () => {
    const chapter = dictationGameScripturePage('chapter-1');
    expect(chapter).not.toBeNull();
    expect(dictationGameScriptureStamp(chapter!)).toBe(
      'Quyển 1 · Chặng 1 · Thạch Hầu Xuất Thế',
    );
    expect(dictationGameScriptureProgress(chapter!)).toBe('Trang 1/9');

    const final = dictationGameScripturePage('final');
    expect(final).not.toBeNull();
    expect(dictationGameScriptureStamp(final!)).toBe(
      'Quyển 1 · Tổng kết · 81 kiếp nạn',
    );
    expect(dictationGameScriptureProgress(final!)).toBe('Trang cuối');
  });

  it('names Quyển 2 on the reward and reader stamp', () => {
    const chapter = dictationGameScripturePage('q2-chapter-3')!;
    const final = dictationGameScripturePage('q2-final')!;

    expect(dictationGameScriptureStamp(chapter)).toBe(
      'Quyển 2 · Chặng 3 · Hỏa Vân Động',
    );
    expect(dictationGameScriptureProgress(chapter)).toBe('Trang 3/9');
    expect(dictationGameScriptureStamp(final)).toBe(
      'Quyển 2 · Tổng kết · 81 kiếp nạn',
    );
  });

  it('names Quyển 3 on the reward and reader stamp', () => {
    const chapter = dictationGameScripturePage('q3-chapter-9')!;
    const final = dictationGameScripturePage('q3-final')!;

    expect(dictationGameScriptureStamp(chapter)).toBe(
      'Quyển 3 · Chặng 9 · Kinh Cức Lĩnh',
    );
    expect(dictationGameScriptureProgress(chapter)).toBe('Trang 9/9');
    expect(dictationGameScriptureStamp(final)).toBe(
      'Quyển 3 · Tổng kết · 81 kiếp nạn',
    );
  });

  it('counts the chapter pages of the quyển on the final page', () => {
    expect(
      dictationGameFinalProgressLabel(
        dictationGameFinalStatus(['q2-chapter-1', 'chapter-1'], VOLUME_2),
      ),
    ).toBe('Tàng Kinh Các · Quyển 2 · 1/9 trang chặng');
    expect(
      dictationGameFinalProgressLabel(
        dictationGameFinalStatus(['q3-chapter-1', 'q2-chapter-1'], VOLUME_3),
      ),
    ).toBe('Tàng Kinh Các · Quyển 3 · 1/9 trang chặng');
    expect(
      dictationGameFinalProgressLabel(dictationGameFinalStatus([], VOLUME_1)),
    ).toBe('Tàng Kinh Các · Quyển 1 · 0/9 trang chặng');
  });

  it('describes the library by quyển without counting them', () => {
    for (const text of [
      DICTATION_GAME_LIBRARY_DESCRIPTION,
      DICTATION_GAME_LIBRARY_SETTINGS_HINT,
    ]) {
      expect(text).toContain('quyển');
      expect(text).not.toMatch(/\b(9|81) /);
    }
    expect(DICTATION_GAME_LIBRARY_SETTINGS_HINT).toContain('kể cả khi game tắt');
  });

  it('keeps the empty-shelf lines honest about what fills a quyển', () => {
    // The active quyển can be filled by beating a boss; another unlocked
    // quyển gets a neutral line, and neither claims a replay gives nothing.
    expect(DICTATION_GAME_LIBRARY_EMPTY).toContain('Hạ boss');
    expect(DICTATION_GAME_LIBRARY_EMPTY_VOLUME).not.toContain('boss');
    expect(DICTATION_GAME_LIBRARY_EMPTY_VOLUME).not.toMatch(/không|lại/i);
  });

  it('describes the full and partial final page', () => {
    const all = [
      'chapter-1',
      'chapter-2',
      'chapter-3',
      'chapter-4',
      'chapter-5',
      'chapter-6',
      'chapter-7',
      'chapter-8',
      'chapter-9',
    ];

    expect(dictationGameFinalStatusLine(
        dictationGameFinalStatus(all, DICTATION_GAME_VOLUME_1),
      )).toBe(
      'Đủ 9/9 trang chặng — bản đầy đủ.',
    );
    expect(
      dictationGameFinalStatusLine(
        dictationGameFinalStatus(
          ['chapter-2', 'chapter-9'],
          DICTATION_GAME_VOLUME_1,
        ),
      ),
    ).toBe(
      'Còn thiếu 7 trang: chặng 1 (Thạch Hầu Xuất Thế), chặng 3 (Cao Trang), chặng 4 (Lưu Sa Hà), chặng 5 (Hỏa Diệm Sơn), chặng 6 (Ba Tiêu Động), chặng 7 (Bạch Cốt Động), chặng 8 (Tiểu Lôi Âm).',
    );
  });
});

describe('dictation game final status line on Quyển 2', () => {
  it("names the missing chapters from the status's own volume", () => {
    const opened = [
      'chapter-1',
      ...DICTATION_GAME_VOLUME_2.scriptures
        .slice(1)
        .map((scripture) => scripture.id),
    ];

    expect(
      dictationGameFinalStatusLine(
        dictationGameFinalStatus(opened, DICTATION_GAME_VOLUME_2),
      ),
    ).toBe('Còn thiếu 1 trang: chặng 1 (Bình Đỉnh Sơn).');
  });
});

describe('dictation game Thỉnh Kinh missing-page line', () => {
  it('prefixes the missing pages with the quyển they belong to', () => {
    const opened = [
      'chapter-1',
      ...DICTATION_GAME_VOLUME_2.scriptures
        .slice(1)
        .map((scripture) => scripture.id),
    ];

    expect(
      dictationGamePrestigeMissingLine(
        dictationGameFinalStatus(opened, DICTATION_GAME_VOLUME_2),
      ),
    ).toBe('Quyển 2 còn thiếu 1 trang: chặng 1 (Bình Đỉnh Sơn).');
    expect(
      dictationGamePrestigeMissingLine(
        dictationGameFinalStatus(['chapter-2'], DICTATION_GAME_VOLUME_1),
      ),
    ).toMatch(/^Quyển 1 còn thiếu 8 trang: chặng 1 \(Thạch Hầu Xuất Thế\)/);
    expect(
      dictationGamePrestigeMissingLine(
        dictationGameFinalStatus(
          DICTATION_GAME_VOLUME_3.scriptures.slice(1).map((page) => page.id),
          DICTATION_GAME_VOLUME_3,
        ),
      ),
    ).toBe('Quyển 3 còn thiếu 1 trang: chặng 1 (Hoàng Phong Lĩnh).');
  });

  it('keeps the full-collection line when nothing is missing', () => {
    const all = DICTATION_GAME_VOLUME_1.scriptures.map(
      (scripture) => scripture.id,
    );

    expect(
      dictationGamePrestigeMissingLine(
        dictationGameFinalStatus(all, DICTATION_GAME_VOLUME_1),
      ),
    ).toBe('Đủ 9/9 trang chặng — bản đầy đủ.');
  });
});

describe('dictation game foe labels', () => {
  it('labels bosses and minions in Vietnamese', () => {
    expect(dictationGameFoeKindLabel('boss')).toBe('Boss');
    expect(dictationGameFoeKindLabel('minion')).toBe('Tiểu yêu');
  });
});

describe('dictation game battle stamps', () => {
  it('keeps the three static stamps readable without motion', () => {
    expect(DICTATION_GAME_STAMP).toEqual({
      playerAttack: 'VẢ!',
      fled: 'CHẠY MẤT!',
      bossDefeat: 'HẠ GỤC!',
    });
  });

  it('puts the quyển next to the chapter on the HUD line and banner', () => {
    expect(dictationGameChapterLine(1, 2, 'Ngũ Hành Sơn')).toBe(
      'Quyển 1 · Chặng 2 · Ngũ Hành Sơn',
    );
    expect(dictationGameChapterLine(2, 1, 'Bình Đỉnh Sơn')).toBe(
      'Quyển 2 · Chặng 1 · Bình Đỉnh Sơn',
    );
  });

  it('splits the quyển and chặng from the chapter name for narrow slots', () => {
    expect(dictationGameChapterHeading(2, 1)).toBe('Quyển 2 · Chặng 1');
    expect(dictationGameChapterHeading(1, 9)).toBe('Quyển 1 · Chặng 9');
    // The heading plus the name is the accessible full line.
    expect(
      `${dictationGameChapterHeading(2, 1)} · Bình Đỉnh Sơn`,
    ).toBe(dictationGameChapterLine(2, 1, 'Bình Đỉnh Sơn'));
  });

  it('labels the boss intro with its quyển and chapter', () => {
    expect(dictationGameBossBannerLabel(2, 1)).toBe(
      'Boss · Quyển 2 · Chặng 1',
    );
  });
});

describe('dictation game journey and endgame copy', () => {
  function completedProfile(): DictationGameProfile {
    return {
      ...createDefaultDictationGameProfile(),
      level: 12,
      xp: 120,
      streak: 3,
      bestStreak: 8,
      journey: {
        tribulation: 81,
        runs: 2,
        // Runs 2 and up play Quyển 3; its own ids are what it counts.
        scriptures: ['chapter-1', 'q3-chapter-1', 'q3-chapter-2'],
        ngos: ['ngo-1', 'q3-ngo-1', 'q3-ngo-2', 'q3-ngo-3'],
      },
    };
  }

  it('labels the journey drawer and its library hand-off', () => {
    expect(DICTATION_GAME_JOURNEY_TITLE).toBe('Hành trình');
    expect(DICTATION_GAME_JOURNEY_LIBRARY_OPEN).toBe('Mở Tàng Kinh Các');
    expect(DICTATION_GAME_JOURNEY_DESCRIPTION).toContain('9 chặng');
  });

  it('summarises the prestige state and the new run toast', () => {
    const view = dictationGamePrestigeView(completedProfile());

    expect(DICTATION_GAME_PRESTIGE_TITLE).toBe('Thỉnh Kinh');
    expect(DICTATION_GAME_PRESTIGE_ACTION).toBe(
      'Bắt đầu hành trình mới',
    );
    // runs: 2 means two Thỉnh Kinh done, so the run that just ended is ván 3.
    // Pages and ngộ count every quyển: 1 + 2 pages over 27, 1 + 3 ngộ over 243.
    expect(dictationGamePrestigeSummaryLine(view)).toBe(
      'Ván 3 xong · Cấp 12 · 3/27 trang · 4/243 ngộ',
    );
    expect(
      dictationGamePrestigeStartedLine(view),
    ).toBe('Bắt đầu hành trình mới · ván 4 · Quyển 3');
  });

  it('tells the first Thỉnh Kinh that the next run opens Quyển 2', () => {
    const view = dictationGamePrestigeView({
      ...completedProfile(),
      journey: { ...completedProfile().journey, runs: 0 },
    });

    expect(dictationGamePrestigeEyebrow(view)).toBe('Thỉnh Kinh · Quyển 1');
    expect(dictationGamePrestigeNextLine(view)).toBe(
      'Ván 2 mở Quyển 2 · Hậu Thỉnh Kinh — chặng, boss và dòng ngộ mới.',
    );
    expect(
      dictationGamePrestigeStartedLine(view),
    ).toBe('Bắt đầu hành trình mới · ván 2 · Quyển 2');
  });

  it('tells the end of Quyển 2 that the next run opens Quyển 3 · Truyền Kinh', () => {
    const view = dictationGamePrestigeView({
      ...completedProfile(),
      journey: { ...completedProfile().journey, runs: 1 },
    });

    expect(dictationGamePrestigeEyebrow(view)).toBe('Thỉnh Kinh · Quyển 2');
    expect(dictationGamePrestigeNextLine(view)).toBe(
      'Ván 3 mở Quyển 3 · Truyền Kinh — chặng, boss và dòng ngộ mới.',
    );
    expect(dictationGamePrestigeStartedLine(view)).toBe(
      'Bắt đầu hành trình mới · ván 3 · Quyển 3',
    );
  });

  it('tells the last quyển it replays and that the next one is being written', () => {
    const view = dictationGamePrestigeView(completedProfile());
    const line = dictationGamePrestigeNextLine(view);

    expect(dictationGamePrestigeEyebrow(view)).toBe('Thỉnh Kinh · Quyển 3');
    expect(line).toBe(
      'Ván 4 chơi lại Quyển 3; trang hay ngộ còn thiếu vẫn mở tiếp. Bần tăng đang chép quyển sau.',
    );
    // Replay runs still reward whatever the player does not hold yet.
    expect(line).not.toMatch(/không (có|mở) gì mới/);
  });

  it('names the quyển on the run label, map label and companion hint', () => {
    expect(dictationGameRunLabel(3, 3)).toBe('Ván 3 · Quyển 3');
    expect(dictationGameJourneyMapLabel(3)).toBe('Bản đồ 9 chặng · Quyển 3');
    expect(dictationGameCompanionsHint(VOLUME_1)).toContain(
      'gia nhập sau mốc chặng',
    );
    // Derived from the roster: a quyển with a mid-journey recruit recruits.
    expect(
      dictationGameCompanionsHint({
        ...VOLUME_2,
        companions: VOLUME_1.companions,
      }),
    ).toContain('gia nhập sau mốc chặng');
    expect(dictationGameCompanionsHint(VOLUME_2)).not.toContain(
      'gia nhập sau mốc chặng',
    );
    expect(dictationGameCompanionsHint(VOLUME_2)).toContain('đi cùng');
    expect(dictationGameCompanionsHint(VOLUME_3)).toContain('đi cùng');
    expect(dictationGameCompanionsHint(VOLUME_3)).not.toContain(
      'gia nhập sau mốc chặng',
    );
  });

  it("measures a final page in its own quyển and gives chapters no status", () => {
    const page2 = dictationGameScripturePage('q2-final')!;
    expect(
      dictationGameFinalStatusForPage(page2, ['chapter-1', 'q2-chapter-3']),
    ).toMatchObject({
      volume: 2,
      openedChapters: 1,
      missingScriptureIds: expect.arrayContaining(['q2-chapter-1']),
    });
    expect(
      dictationGameFinalStatusForPage(dictationGameScripturePage('final')!, [
        'chapter-1',
      ]),
    ).toMatchObject({ volume: 1, openedChapters: 1 });
    expect(
      dictationGameFinalStatusForPage(
        dictationGameScripturePage('chapter-1')!,
        ['chapter-1'],
      ),
    ).toBeNull();
  });

  it('warns that the reset keeps dictation and video progress', () => {
    expect(DICTATION_GAME_RESET_ACTION).toBe('Xoá hành trình');
    expect(DICTATION_GAME_RESET_CONFIRM).toBe('Xoá hành trình');
    expect(DICTATION_GAME_RESET_CANCEL).toBe('Giữ lại');
    expect(DICTATION_GAME_RESET_TITLE).toBe('Xoá hành trình?');
    expect(DICTATION_GAME_RESET_DESCRIPTION).toContain('Nghe chép');
    expect(DICTATION_GAME_RESET_DESCRIPTION).toContain('tiến trình video');
    expect(DICTATION_GAME_RESET_TOAST).toBe('Đã xoá hành trình');
  });
});
