import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_BOSSES,
  DICTATION_GAME_CHAPTERS,
  DICTATION_GAME_COMPANIONS,
  DICTATION_GAME_MINIONS,
  DICTATION_GAME_PLAYER,
  DICTATION_GAME_PLAYER_FORMS,
  DICTATION_GAME_VOLUME_1,
  bossForTribulation,
  chapterForTribulation,
  chapterNumberForTribulation,
  companionsUnlockedAt,
  dictationGamePlayerFormForTribulation,
  foeForTribulation,
  tribulationInChapter,
  validateDictationGameJourney,
} from '@/lib/dictation-game';

const VOLUME_1 = DICTATION_GAME_VOLUME_1;

function names(entries: readonly { name: string }[]): string[] {
  return entries.map((entry) => entry.name);
}

const EXPECTED_CHAPTERS = [
  ['Thạch Hầu Xuất Thế', 'Ma mới công sở: thử việc, làm quen, nhóm chat công ty'],
  ['Ngũ Hành Sơn', 'Để mai tính, động lực thoái hóa, sáng thứ Hai'],
  ['Cao Trang', 'Ra mắt, xem mắt, bao giờ cưới'],
  ['Lưu Sa Hà', 'Nhóm chat, đã xem không trả lời, mạng xã hội'],
  ['Hỏa Diệm Sơn', 'Deadline, sếp, họp hành, tăng ca'],
  ['Ba Tiêu Động', 'Tết, họ hàng hỏi han, con nhà người ta'],
  ['Bạch Cốt Động', 'Giao tiếp giả trân, xã giao, sống ảo'],
  ['Tiểu Lôi Âm', 'Thầy chữa lành, khóa học làm giàu'],
  ['Linh Sơn', 'Tuổi băm, sức khỏe, nghĩ nhiều, làm người lớn'],
];

const EXPECTED_BOSSES = [
  'Hỗn Thế Ma Vương',
  'Hắc Phong Quái',
  'Trư Bát Giới',
  'Sa Tăng',
  'Ngưu Ma Vương',
  'Thiết Phiến Công Chúa',
  'Bạch Cốt Tinh',
  'Hoàng Mi Quái',
  'Lục Nhĩ Mi Hầu',
];

const EXPECTED_COMPANIONS = ['Đường Tăng', 'Bạch Long Mã', 'Trư Bát Giới', 'Sa Tăng'];

describe('dictation game journey data', () => {
  it('ships the protagonist as Tôn Ngộ Không', () => {
    expect(DICTATION_GAME_PLAYER).toEqual({
      id: 'player-te-thien',
      name: 'Tôn Ngộ Không',
    });
    expect(DICTATION_GAME_PLAYER_FORMS.map((form) => form.label)).toEqual([
      'Thạch Hầu',
      'Mỹ Hầu Vương',
      'Tề Thiên Đại Thánh',
      'Hành giả',
      'Đấu Chiến Thắng Phật',
    ]);
  });

  it('moves the protagonist form at chapter boundaries', () => {
    expect(dictationGamePlayerFormForTribulation(0).key).toBe('stone');
    expect(dictationGamePlayerFormForTribulation(8).key).toBe('stone');
    expect(dictationGamePlayerFormForTribulation(9).key).toBe('monkey');
    expect(dictationGamePlayerFormForTribulation(26).key).toBe('monkey');
    expect(dictationGamePlayerFormForTribulation(27).key).toBe('sage');
    expect(dictationGamePlayerFormForTribulation(53).key).toBe('sage');
    expect(dictationGamePlayerFormForTribulation(54).key).toBe('pilgrim');
    expect(dictationGamePlayerFormForTribulation(80).key).toBe('pilgrim');
    expect(dictationGamePlayerFormForTribulation(81).key).toBe('buddha');
    expect(dictationGamePlayerFormForTribulation(999).key).toBe('buddha');
    expect(dictationGamePlayerFormForTribulation(-1).key).toBe('stone');
  });

  it('ships nine chapters, nine bosses, four companions and minions', () => {
    expect(DICTATION_GAME_CHAPTERS).toHaveLength(9);
    expect(DICTATION_GAME_BOSSES).toHaveLength(9);
    expect(DICTATION_GAME_COMPANIONS).toHaveLength(4);
    expect(DICTATION_GAME_MINIONS.length).toBeGreaterThanOrEqual(2);
    expect(DICTATION_GAME_MINIONS.length).toBeLessThanOrEqual(3);
  });

  it('keeps the spec chapter names and everyday themes', () => {
    expect(
      DICTATION_GAME_CHAPTERS.map((chapter) => [chapter.name, chapter.theme]),
    ).toEqual(EXPECTED_CHAPTERS);
    expect(
      DICTATION_GAME_CHAPTERS.map((chapter) => chapter.number),
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('keeps the spec boss order and one boss per chapter', () => {
    expect(DICTATION_GAME_BOSSES.map((boss) => boss.name)).toEqual(
      EXPECTED_BOSSES,
    );
    expect(DICTATION_GAME_BOSSES.map((boss) => boss.chapter)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
  });

  it('keeps the four companion beats', () => {
    expect(DICTATION_GAME_COMPANIONS.map((companion) => companion.name)).toEqual(
      EXPECTED_COMPANIONS,
    );
    expect(
      DICTATION_GAME_COMPANIONS.map((companion) => companion.joinsAfterChapter),
    ).toEqual([0, 2, 3, 4]);
  });

  it('has unique, non-empty ids and copy', () => {
    const entities = [
      DICTATION_GAME_PLAYER,
      ...DICTATION_GAME_CHAPTERS,
      ...DICTATION_GAME_BOSSES,
      ...DICTATION_GAME_COMPANIONS,
      ...DICTATION_GAME_MINIONS,
    ];
    const ids = entities.map((entity) => entity.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const entity of entities) {
      expect(entity.id.trim().length).toBeGreaterThan(0);
      expect(entity.name.trim().length).toBeGreaterThan(0);
    }
    for (const chapter of DICTATION_GAME_CHAPTERS) {
      expect(chapter.theme.trim().length).toBeGreaterThan(0);
    }
    for (const boss of DICTATION_GAME_BOSSES) {
      expect(boss.title.trim().length).toBeGreaterThan(0);
      expect(boss.taunt.trim().length).toBeGreaterThan(0);
      expect(boss.taunt.length).toBeLessThanOrEqual(180);
    }
    for (const companion of DICTATION_GAME_COMPANIONS) {
      expect(companion.beat.trim().length).toBeGreaterThan(0);
    }
  });

  it('points every chapter at its boss and companion', () => {
    for (const chapter of DICTATION_GAME_CHAPTERS) {
      const boss = DICTATION_GAME_BOSSES.find(
        (entry) => entry.id === chapter.bossId,
      );
      expect(boss).toBeDefined();
      expect(boss!.chapter).toBe(chapter.number);
      expect(DICTATION_GAME_BOSSES.filter((entry) => entry.chapter === chapter.number)).toHaveLength(1);

      if (chapter.companionId !== null) {
        const companion = DICTATION_GAME_COMPANIONS.find(
          (entry) => entry.id === chapter.companionId,
        );
        expect(companion).toBeDefined();
        expect(companion!.joinsAfterChapter).toBeLessThanOrEqual(
          chapter.number,
        );
      }
    }
  });

  it('reports no data validation issues', () => {
    expect(validateDictationGameJourney(DICTATION_GAME_VOLUME_1)).toEqual([]);
  });

  it('has no retired orb or banned IP terms', () => {
    const blob = JSON.stringify({
      chapters: DICTATION_GAME_CHAPTERS,
      bosses: DICTATION_GAME_BOSSES,
      companions: DICTATION_GAME_COMPANIONS,
      minions: DICTATION_GAME_MINIONS,
    }).toLowerCase();

    for (const term of [
      'dragon ball',
      'goku',
      'songoku',
      'saiyan',
      'doraemon',
      'ngọc rồng',
      'orb',
    ]) {
      expect(blob).not.toContain(term);
    }
  });
});

describe('dictation game journey mapping', () => {
  it('maps chapter as floor((tribulation - 1) / 9) + 1', () => {
    expect(chapterNumberForTribulation(0)).toBe(1);
    expect(chapterNumberForTribulation(1)).toBe(1);
    expect(chapterNumberForTribulation(9)).toBe(1);
    expect(chapterNumberForTribulation(10)).toBe(2);
    expect(chapterNumberForTribulation(18)).toBe(2);
    expect(chapterNumberForTribulation(19)).toBe(3);
    expect(chapterNumberForTribulation(80)).toBe(9);
    expect(chapterNumberForTribulation(81)).toBe(9);
  });

  it('reports progress inside the chapter for the HUD', () => {
    expect(tribulationInChapter(0)).toBe(0);
    expect(tribulationInChapter(1)).toBe(1);
    expect(tribulationInChapter(9)).toBe(9);
    expect(tribulationInChapter(10)).toBe(1);
    expect(tribulationInChapter(18)).toBe(9);
    expect(tribulationInChapter(81)).toBe(9);
  });

  it('gives every chapter the ninth tribulation boss', () => {
    for (let tribulation = 1; tribulation <= 81; tribulation += 1) {
      const chapter = chapterForTribulation(tribulation, VOLUME_1);
      expect(chapter.number).toBe(
        chapterNumberForTribulation(tribulation),
      );
      const boss = bossForTribulation(tribulation, VOLUME_1);
      if (tribulation % 9 === 0) {
        expect(boss?.id).toBe(chapter.bossId);
      } else {
        expect(boss).toBeNull();
      }
    }
  });

  it('resolves the chapter boss or a rotating minion', () => {
    expect(foeForTribulation(9, VOLUME_1)).toMatchObject({
      kind: 'boss',
      name: 'Hỗn Thế Ma Vương',
    });
    expect(foeForTribulation(81, VOLUME_1)).toMatchObject({
      kind: 'boss',
      name: 'Lục Nhĩ Mi Hầu',
    });
    expect(foeForTribulation(1, VOLUME_1).kind).toBe('minion');
    expect(foeForTribulation(1, VOLUME_1).id).toBe(DICTATION_GAME_MINIONS[0]!.id);
    expect(foeForTribulation(2, VOLUME_1).id).toBe(DICTATION_GAME_MINIONS[1]!.id);
    expect(
      foeForTribulation(1 + DICTATION_GAME_MINIONS.length, VOLUME_1).id,
    ).toBe(DICTATION_GAME_MINIONS[0]!.id);
  });

  it('unlocks companions on the boss tribulation that clears their chapter', () => {
    expect(names(companionsUnlockedAt(0, VOLUME_1))).toEqual([
      'Đường Tăng',
    ]);
    expect(names(companionsUnlockedAt(17, VOLUME_1))).toEqual([
      'Đường Tăng',
    ]);
    expect(names(companionsUnlockedAt(18, VOLUME_1))).toEqual([
      'Đường Tăng',
      'Bạch Long Mã',
    ]);
    expect(names(companionsUnlockedAt(19, VOLUME_1))).toEqual([
      'Đường Tăng',
      'Bạch Long Mã',
    ]);
    expect(names(companionsUnlockedAt(27, VOLUME_1))).toEqual([
      'Đường Tăng',
      'Bạch Long Mã',
      'Trư Bát Giới',
    ]);
    expect(names(companionsUnlockedAt(28, VOLUME_1))).toEqual([
      'Đường Tăng',
      'Bạch Long Mã',
      'Trư Bát Giới',
    ]);
    expect(names(companionsUnlockedAt(36, VOLUME_1))).toEqual([
      'Đường Tăng',
      'Bạch Long Mã',
      'Trư Bát Giới',
      'Sa Tăng',
    ]);
    expect(names(companionsUnlockedAt(81, VOLUME_1))).toEqual([
      'Đường Tăng',
      'Bạch Long Mã',
      'Trư Bát Giới',
      'Sa Tăng',
    ]);
  });
});
