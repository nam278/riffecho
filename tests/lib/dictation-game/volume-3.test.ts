import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_BANNED_TERMS,
  DICTATION_GAME_MINIONS,
  DICTATION_GAME_NGO_MAX_LENGTH,
  DICTATION_GAME_SCRIPTURE_MORAL_MAX_LENGTH,
  DICTATION_GAME_VOLUMES,
  DICTATION_GAME_VOLUME_1,
  DICTATION_GAME_VOLUME_2,
  DICTATION_GAME_VOLUME_3,
  companionsUnlockedAt,
  dictationGameScripturePage,
  dictationGameVolumeForRuns,
  validateDictationGameVolumes,
  type DictationGameVolume,
} from '@/lib/dictation-game';

const VOLUME_1 = DICTATION_GAME_VOLUME_1;
const VOLUME_2 = DICTATION_GAME_VOLUME_2;
const VOLUME_3 = DICTATION_GAME_VOLUME_3;
const ALL = [VOLUME_1, VOLUME_2, VOLUME_3] as const;
const LABEL = 'Quyển 3 · Truyền Kinh';

/** Spec #148 table: chapter, boss, in journey order. */
const EXPECTED_JOURNEY = [
  ['Hoàng Phong Lĩnh', 'Hoàng Phong Quái'],
  ['Hoàng Hoa Quán', 'Bách Nhãn Ma Quân'],
  ['Xa Trì Quốc', 'Tam Tiên Xa Trì'],
  ['Ẩn Vụ Sơn', 'Kim Tiền Báo'],
  ['Tỳ Khưu Quốc', 'Bạch Lộc Tinh'],
  ['Kim Bình Phủ', 'Tê Giác Tinh'],
  ['Bích Ba Đàm', 'Cửu Đầu Trùng'],
  ['Sư Đà Lĩnh', 'Bạch Tượng'],
  ['Kinh Cức Lĩnh', 'Mộc Tiên Tứ Lão'],
];

const BRAND_TERMS = [
  'zalo',
  'tiktok',
  'facebook',
  'youtube',
  'instagram',
  'messenger',
  'shopee',
  'chatgpt',
];

/** Words that would mean a death or medical advice; Quyển 3 has neither. */
const FORBIDDEN_THEMES = [
  'qua đời',
  'từ trần',
  'đám tang',
  'tang lễ',
  'di ảnh',
  'bệnh viện',
  'chẩn đoán',
  'uống thuốc',
];

function volumeBlob(volume: DictationGameVolume): string {
  return JSON.stringify({ ...volume, minions: DICTATION_GAME_MINIONS })
    .toLowerCase();
}

function issuesFor(volume: DictationGameVolume): string[] {
  return validateDictationGameVolumes([VOLUME_1, VOLUME_2, volume]);
}

/** Every narration string: story pages, final page and ngộ lines. */
function narration(volume: DictationGameVolume): string[] {
  return [
    ...volume.ngos.map((ngo) => ngo.text),
    ...volume.scriptures.map((page) => page.text),
    volume.final.text,
  ];
}

/** Text outside “…” dialogue, where only the narrator speaks. */
function outsideDialogue(text: string): string {
  return text.replace(/“[^”]*”/g, '');
}

/**
 * "ông" as a noun or compound, never the narrator referring to himself:
 * family and elder words, counted/pluralised men and a few named cases.
 */
const NOT_NARRATOR_ONG = new RegExp(
  [
    'ông (?:bà|nội|ngoại|bạn|bố|Thọ|cụ|già|lão|chồng|thứ|ngân hàng)',
    'hai ông cháu',
    '(?:ba|bốn|mấy|các|một) ông',
    // Third persons: the banker ("ở nhờ ông ấy", the drawn "ông to to"), a
    // king, the fortune tellers, the bus passengers and the park friends.
    'ở nhờ ông ấy',
    'ông to to đội mũ',
    'ông vua',
    'ông (?:nhất|hai|ba) đoán',
    'hai ông (?:kia|nói)',
    'ông sợ (?:lạnh|nóng|bụi)',
    'ông bịt kín',
    'ông rủ (?:cờ|thơ|đánh pickleball|chơi cây cảnh)',
    // The grandpa title itself ("lên chức ông", a child calling others "ông").
    'chức ông',
    'là ông, trừ bần tăng',
    'chức ông',
    'ông sợ (?:lạnh|nóng|bụi)',
  ].join('|'),
  'giu',
);

describe('Quyển 3 · Truyền Kinh registration', () => {
  it('ships after Quyển 2: the third run plays it, later runs replay it', () => {
    expect(DICTATION_GAME_VOLUMES).toEqual([VOLUME_1, VOLUME_2, VOLUME_3]);
    expect(dictationGameVolumeForRuns(1)).toBe(VOLUME_2);
    expect(dictationGameVolumeForRuns(2)).toBe(VOLUME_3);
    expect(dictationGameVolumeForRuns(3)).toBe(VOLUME_3);
    expect(dictationGameVolumeForRuns(40)).toBe(VOLUME_3);
    expect(VOLUME_3.number).toBe(3);
    expect(VOLUME_3.name).toBe(LABEL);
  });

  it('resolves its pages from the shipped list', () => {
    expect(dictationGameScripturePage('q3-chapter-9')).toMatchObject({
      kind: 'chapter',
      volume: 3,
      chapterName: 'Kinh Cức Lĩnh',
    });
    expect(dictationGameScripturePage('q3-final')).toMatchObject({
      kind: 'final',
      volume: 3,
      title: 'Chân Kinh Truyền Lại',
    });
    expect(dictationGameScripturePage('q2-final')).toMatchObject({ volume: 2 });
    expect(dictationGameScripturePage('q4-final')).toBeNull();
  });

  it('passes the volume validator with all three quyển, ids unique across them', () => {
    expect(validateDictationGameVolumes(ALL)).toEqual([]);
    expect(validateDictationGameVolumes()).toEqual([]);
  });
});

describe('Quyển 3 · Truyền Kinh content', () => {
  it('follows the spec chapter and boss table in order', () => {
    expect(
      VOLUME_3.chapters.map((chapter) => [
        chapter.name,
        VOLUME_3.bosses.find((boss) => boss.id === chapter.bossId)?.name,
      ]),
    ).toEqual(EXPECTED_JOURNEY);
    expect(VOLUME_3.bosses.map((boss) => boss.chapter)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
  });

  it('uses q3- ids and boss ids new to every earlier quyển', () => {
    expect(VOLUME_3.chapters.map((chapter) => chapter.id)).toEqual(
      Array.from({ length: 9 }, (_, index) => `q3-chapter-${index + 1}`),
    );
    expect(VOLUME_3.ngos.map((ngo) => ngo.id)).toEqual(
      Array.from({ length: 81 }, (_, index) => `q3-ngo-${index + 1}`),
    );
    expect(VOLUME_3.scriptures.map((page) => page.id)).toEqual(
      Array.from({ length: 9 }, (_, index) => `q3-chapter-${index + 1}`),
    );
    expect(VOLUME_3.final.id).toBe('q3-final');

    const earlierBosses = new Set(
      [...VOLUME_1.bosses, ...VOLUME_2.bosses].map((boss) => boss.id),
    );
    for (const boss of VOLUME_3.bosses) {
      expect(boss.id).toMatch(/^boss-[a-z0-9-]+$/);
      expect(earlierBosses.has(boss.id)).toBe(false);
    }
  });

  it('has nine short, fresh ngộ lines per chapter', () => {
    const earlier = new Set(
      [...VOLUME_1.ngos, ...VOLUME_2.ngos].map((ngo) => ngo.text),
    );
    const texts = VOLUME_3.ngos.map((ngo) => ngo.text);

    for (let chapter = 1; chapter <= 9; chapter += 1) {
      expect(VOLUME_3.ngos.filter((ngo) => ngo.chapter === chapter)).toHaveLength(
        9,
      );
    }
    for (const text of texts) {
      expect(text.trim()).toBe(text);
      expect(text.length).toBeLessThanOrEqual(DICTATION_GAME_NGO_MAX_LENGTH);
      expect(earlier.has(text)).toBe(false);
    }
    expect(new Set(texts).size).toBe(81);
  });

  it('writes nine "Kinh …" story pages and a final page with fresh morals', () => {
    for (const page of VOLUME_3.scriptures) {
      expect(page.title.startsWith('Kinh ')).toBe(true);
    }
    const morals = [...VOLUME_3.scriptures, VOLUME_3.final].map(
      (page) => page.moral,
    );
    const earlier = new Set(
      [
        ...VOLUME_1.scriptures,
        VOLUME_1.final,
        ...VOLUME_2.scriptures,
        VOLUME_2.final,
      ].map((page) => page.moral),
    );
    for (const moral of morals) {
      expect(moral.length).toBeLessThanOrEqual(
        DICTATION_GAME_SCRIPTURE_MORAL_MAX_LENGTH,
      );
      expect(earlier.has(moral)).toBe(false);
    }
    expect(new Set(morals).size).toBe(10);
  });

  it('brings all four companions from tribulation 0 with new titles', () => {
    expect(
      VOLUME_3.companions.map((companion) => companion.joinsAfterChapter),
    ).toEqual([0, 0, 0, 0]);
    expect(VOLUME_3.companions.map((companion) => companion.id)).toEqual(
      VOLUME_1.companions.map((companion) => companion.id),
    );
    expect(companionsUnlockedAt(0, VOLUME_3)).toHaveLength(4);
    expect(VOLUME_3.companions.map((companion) => companion.title)).toEqual([
      'Sư Phụ Lên Chức Ông',
      'Chiến Mã Chở Cháu',
      'Chủ Quán Ham Vui',
      'Bạn Già Trầm Tính',
    ]);
  });

  it('keeps boss taunts inside the intro budget', () => {
    for (const boss of VOLUME_3.bosses) {
      expect(boss.taunt.length).toBeLessThanOrEqual(180);
    }
  });

  it('keeps the narrator "bần tăng": no "tôi" outside spoken dialogue', () => {
    for (const text of narration(VOLUME_3)) {
      expect(outsideDialogue(text).toLowerCase()).not.toMatch(/\btôi\b/);
    }
  });

  it('never lets "ông" narrate: every quyển keeps the narrator "bần tăng"', () => {
    const offenders: string[] = [];
    for (const volume of ALL) {
      for (const text of narration(volume)) {
        const bare = outsideDialogue(text).replace(NOT_NARRATOR_ONG, '');
        if (/(?<!\p{L})ông(?!\p{L})/iu.test(bare)) offenders.push(text);
      }
    }

    expect(offenders).toEqual([]);
  });

  it('keeps banned IP, brand names, deaths and medical advice out of every string', () => {
    const blob = volumeBlob(VOLUME_3);
    for (const term of [
      ...DICTATION_GAME_BANNED_TERMS,
      ...BRAND_TERMS,
      ...FORBIDDEN_THEMES,
    ]) {
      expect(blob).not.toContain(term);
    }
  });
});

describe('Quyển 3 · Truyền Kinh broken copies', () => {
  it('flags a missing line and a missing page', () => {
    const issues = issuesFor({
      ...VOLUME_3,
      ngos: VOLUME_3.ngos.slice(0, 80),
      scriptures: VOLUME_3.scriptures.slice(0, 8),
    });

    expect(issues).toContain(`${LABEL}: expected 81 ngộ lines, got 80`);
    expect(issues).toContain(`${LABEL}: expected 9 chapter scriptures, got 8`);
  });

  it('flags ids without the q3- prefix and a Quyển 2 id', () => {
    const ngos = [...VOLUME_3.ngos];
    ngos[0] = { ...ngos[0]!, id: 'q2-ngo-1' };

    const issues = issuesFor({
      ...VOLUME_3,
      ngos,
      final: { ...VOLUME_3.final, id: 'final' },
    });

    expect(issues).toContain(
      `${LABEL}: ngo-1 must have id q3-ngo-1, got q2-ngo-1`,
    );
    expect(issues).toContain(
      `${LABEL}: final page must have id q3-final, got final`,
    );
    expect(issues).toContain('ngộ ids must be unique across volumes');
    expect(issues).toContain('scripture ids must be unique across volumes');
  });

  it('flags a boss id reused from Quyển 2', () => {
    const bosses = [...VOLUME_3.bosses];
    bosses[0] = { ...bosses[0]!, id: VOLUME_2.bosses[0]!.id };
    const chapters = [...VOLUME_3.chapters];
    chapters[0] = { ...chapters[0]!, bossId: VOLUME_2.bosses[0]!.id };

    expect(issuesFor({ ...VOLUME_3, bosses, chapters })).toContain(
      'boss ids must be unique across volumes',
    );
  });
});
