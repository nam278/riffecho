import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_BANNED_TERMS,
  DICTATION_GAME_MINIONS,
  DICTATION_GAME_NGO_MAX_LENGTH,
  DICTATION_GAME_SCRIPTURE_MORAL_MAX_LENGTH,
  DICTATION_GAME_VOLUMES,
  DICTATION_GAME_VOLUME_1,
  DICTATION_GAME_VOLUME_2,
  companionsUnlockedAt,
  dictationGameScripturePage,
  dictationGameVolumeForRuns,
  validateDictationGameVolumes,
  type DictationGameNgo,
  type DictationGameVolume,
} from '@/lib/dictation-game';

const VOLUME_1 = DICTATION_GAME_VOLUME_1;
const VOLUME_2 = DICTATION_GAME_VOLUME_2;
const BOTH = [VOLUME_1, VOLUME_2] as const;
const LABEL = 'Quyển 2 · Hậu Thỉnh Kinh';

/** Spec #139 table: chapter, boss, in journey order. */
const EXPECTED_JOURNEY = [
  ['Bình Đỉnh Sơn', 'Kim Giác & Ngân Giác'],
  ['Tỳ Bà Động', 'Bò Cạp Tinh'],
  ['Hỏa Vân Động', 'Hồng Hài Nhi'],
  ['Kim Đâu Động', 'Thanh Ngưu Tinh'],
  ['Bàn Tơ Động', 'Nhện Tinh'],
  ['Ô Kê Quốc', 'Thanh Sư'],
  ['Thiên Trúc Quốc', 'Ngọc Thố'],
  ['Ba Nguyệt Động', 'Hoàng Bào Quái'],
  ['Thông Thiên Hà', 'Rùa Trắng'],
];

/** Real brands the content must name generically ("nhóm chat", "mạng"). */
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

/** Quyển 1 punchlines (research notes) that Quyển 2 must not reuse verbatim. */
const QUYEN_1_PUNCHLINES = [
  '+1 máy',
  'thua đời 1:0',
  'tích lũy tài sản',
  'động lực thoái hóa',
  'đại đại đi',
  'kính thưa hội đồng xét xử',
  'dữ liệu không khớp',
  'thân chưa mà giỡn',
  'hướng nội hết phần đời còn lại',
  'hên lắm mới xui',
  'thiếu cái áo cà sa',
  'chắc chắn có ai đó đang hại mình',
  'cũng cũng',
  'kiếp nạn thứ 82',
  'kiếp nạn thứ tám mươi hai',
];

function volumeBlob(volume: DictationGameVolume): string {
  return JSON.stringify({ ...volume, minions: DICTATION_GAME_MINIONS })
    .toLowerCase();
}

function issuesFor(volume: DictationGameVolume): string[] {
  return validateDictationGameVolumes([VOLUME_1, volume]);
}

describe('Quyển 2 · Hậu Thỉnh Kinh registration', () => {
  it('ships after Quyển 1: the second run plays it, later runs replay it', () => {
    expect(DICTATION_GAME_VOLUMES).toEqual([VOLUME_1, VOLUME_2]);
    expect(dictationGameVolumeForRuns(0)).toBe(VOLUME_1);
    expect(dictationGameVolumeForRuns(1)).toBe(VOLUME_2);
    expect(dictationGameVolumeForRuns(2)).toBe(VOLUME_2);
    expect(dictationGameVolumeForRuns(9)).toBe(VOLUME_2);
    expect(VOLUME_2.number).toBe(2);
    expect(VOLUME_2.name).toBe(LABEL);
  });

  it('resolves its pages from the shipped list', () => {
    expect(dictationGameScripturePage('q2-chapter-9')).toMatchObject({
      kind: 'chapter',
      volume: 2,
      chapterName: 'Thông Thiên Hà',
    });
    expect(dictationGameScripturePage('q2-final')).toMatchObject({
      kind: 'final',
      volume: 2,
      title: 'Chân Kinh Đủ Chỉ Tiêu',
    });
    expect(dictationGameScripturePage('final')).toMatchObject({
      kind: 'final',
      volume: 1,
    });
    expect(dictationGameScripturePage('q3-final')).toBeNull();
  });

  it('passes the volume validator next to Quyển 1', () => {
    expect(validateDictationGameVolumes(BOTH)).toEqual([]);
  });

  it('is the second volume once a list carries it', () => {
    expect(dictationGameVolumeForRuns(1, BOTH)).toBe(VOLUME_2);
    expect(dictationGameScripturePage('q2-chapter-1', BOTH)).toMatchObject({
      kind: 'chapter',
      volume: 2,
      chapterName: 'Bình Đỉnh Sơn',
    });
    expect(dictationGameScripturePage('q2-final', BOTH)).toMatchObject({
      kind: 'final',
      volume: 2,
    });
  });
});

describe('Quyển 2 · Hậu Thỉnh Kinh content', () => {
  it('follows the spec chapter and boss table in order', () => {
    expect(
      VOLUME_2.chapters.map((chapter) => [
        chapter.name,
        VOLUME_2.bosses.find((boss) => boss.id === chapter.bossId)?.name,
      ]),
    ).toEqual(EXPECTED_JOURNEY);
    expect(VOLUME_2.bosses.map((boss) => boss.chapter)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
  });

  it('uses volume-prefixed ids and new boss ids', () => {
    expect(VOLUME_2.chapters.map((chapter) => chapter.id)).toEqual(
      Array.from({ length: 9 }, (_, index) => `q2-chapter-${index + 1}`),
    );
    expect(VOLUME_2.ngos.map((ngo) => ngo.id)).toEqual(
      Array.from({ length: 81 }, (_, index) => `q2-ngo-${index + 1}`),
    );
    expect(VOLUME_2.scriptures.map((page) => page.id)).toEqual(
      Array.from({ length: 9 }, (_, index) => `q2-chapter-${index + 1}`),
    );
    expect(VOLUME_2.final.id).toBe('q2-final');

    const quyen1Bosses = new Set(VOLUME_1.bosses.map((boss) => boss.id));
    for (const boss of VOLUME_2.bosses) {
      expect(boss.id).toMatch(/^boss-[a-z0-9-]+$/);
      expect(quyen1Bosses.has(boss.id)).toBe(false);
    }
  });

  it('has nine short, fresh ngộ lines per chapter', () => {
    const quyen1Lines = new Set(VOLUME_1.ngos.map((ngo) => ngo.text));
    const texts = VOLUME_2.ngos.map((ngo) => ngo.text);

    for (let chapter = 1; chapter <= 9; chapter += 1) {
      expect(
        VOLUME_2.ngos.filter((ngo: DictationGameNgo) => ngo.chapter === chapter),
      ).toHaveLength(9);
    }
    for (const text of texts) {
      expect(text.trim()).toBe(text);
      expect(text.length).toBeLessThanOrEqual(DICTATION_GAME_NGO_MAX_LENGTH);
      expect(quyen1Lines.has(text)).toBe(false);
    }
    expect(new Set(texts).size).toBe(81);
  });

  it('writes nine "Kinh …" story pages and a final page with fresh morals', () => {
    for (const page of VOLUME_2.scriptures) {
      expect(page.title.startsWith('Kinh ')).toBe(true);
    }
    const morals = [...VOLUME_2.scriptures, VOLUME_2.final].map(
      (page) => page.moral,
    );
    const quyen1Morals = new Set(
      [...VOLUME_1.scriptures, VOLUME_1.final].map((page) => page.moral),
    );
    for (const moral of morals) {
      expect(moral.length).toBeLessThanOrEqual(
        DICTATION_GAME_SCRIPTURE_MORAL_MAX_LENGTH,
      );
      expect(quyen1Morals.has(moral)).toBe(false);
    }
    expect(new Set(morals).size).toBe(10);
  });

  it('brings all four companions from tribulation 0', () => {
    expect(
      VOLUME_2.companions.map((companion) => companion.joinsAfterChapter),
    ).toEqual([0, 0, 0, 0]);
    expect(VOLUME_2.companions.map((companion) => companion.id)).toEqual(
      VOLUME_1.companions.map((companion) => companion.id),
    );
    expect(companionsUnlockedAt(0, VOLUME_2)).toHaveLength(4);
  });

  it('keeps boss taunts inside the intro budget', () => {
    for (const boss of VOLUME_2.bosses) {
      expect(boss.taunt.length).toBeLessThanOrEqual(180);
    }
  });

  it('keeps banned IP, brand names and Quyển 1 punchlines out of every string', () => {
    const blob = volumeBlob(VOLUME_2);
    for (const term of [...DICTATION_GAME_BANNED_TERMS, ...BRAND_TERMS]) {
      expect(blob).not.toContain(term);
    }
    for (const punchline of QUYEN_1_PUNCHLINES) {
      expect(blob).not.toContain(punchline);
    }
  });
});

describe('Quyển 2 · Hậu Thỉnh Kinh broken copies', () => {
  it('flags a missing line and a missing page', () => {
    const issues = issuesFor({
      ...VOLUME_2,
      ngos: VOLUME_2.ngos.slice(0, 80),
      scriptures: VOLUME_2.scriptures.slice(0, 8),
    });

    expect(issues).toContain(`${LABEL}: expected 81 ngộ lines, got 80`);
    expect(issues).toContain(`${LABEL}: expected 9 chapter scriptures, got 8`);
  });

  it('flags ids without the volume prefix', () => {
    const ngos = [...VOLUME_2.ngos];
    ngos[0] = { ...ngos[0]!, id: 'ngo-1' };
    const scriptures = [...VOLUME_2.scriptures];
    scriptures[0] = { ...scriptures[0]!, id: 'chapter-1' };

    const issues = issuesFor({
      ...VOLUME_2,
      ngos,
      scriptures,
      final: { ...VOLUME_2.final, id: 'final' },
    });

    expect(issues).toContain(`${LABEL}: ngo-1 must have id q2-ngo-1, got ngo-1`);
    expect(issues).toContain(
      `${LABEL}: chapter-1 must have id q2-chapter-1, got chapter-1`,
    );
    expect(issues).toContain(
      `${LABEL}: final page must have id q2-final, got final`,
    );
    expect(issues).toContain('ngộ ids must be unique across volumes');
    expect(issues).toContain('scripture ids must be unique across volumes');
  });

  it('flags a boss id reused from Quyển 1', () => {
    const bosses = [...VOLUME_2.bosses];
    bosses[0] = { ...bosses[0]!, id: VOLUME_1.bosses[0]!.id };
    const chapters = [...VOLUME_2.chapters];
    chapters[0] = { ...chapters[0]!, bossId: VOLUME_1.bosses[0]!.id };

    expect(issuesFor({ ...VOLUME_2, bosses, chapters })).toContain(
      'boss ids must be unique across volumes',
    );
  });

  it('flags an overlong ngộ line and a wrong page title', () => {
    const ngos = [...VOLUME_2.ngos];
    ngos[4] = { ...ngos[4]!, text: 'x'.repeat(DICTATION_GAME_NGO_MAX_LENGTH + 1) };
    const scriptures = [...VOLUME_2.scriptures];
    scriptures[2] = { ...scriptures[2]!, title: 'Tại Sao' };

    const issues = issuesFor({ ...VOLUME_2, ngos, scriptures });

    expect(issues).toContain(
      `${LABEL}: ngo-5 must be at most ${DICTATION_GAME_NGO_MAX_LENGTH} characters`,
    );
    expect(issues).toContain(`${LABEL}: chapter-3 must start with "Kinh "`);
  });

  it('flags a story out of shape and a missing tâm pháp', () => {
    const scriptures = [...VOLUME_2.scriptures];
    scriptures[5] = {
      ...scriptures[5]!,
      text: 'Một đoạn ngắn thôi.',
      moral: '',
    };

    const issues = issuesFor({
      ...VOLUME_2,
      scriptures,
      final: { ...VOLUME_2.final, moral: ' ' },
    });

    expect(issues).toContain(`${LABEL}: chapter-6 must be at least 700 characters`);
    expect(issues).toContain(`${LABEL}: chapter-6 must have 4–6 paragraphs, got 1`);
    expect(issues).toContain(`${LABEL}: chapter-6 has no moral`);
    expect(issues).toContain(`${LABEL}: final page has no moral`);
  });

  it('flags a banned IP term in a boss taunt and in a story', () => {
    const bosses = [...VOLUME_2.bosses];
    bosses[2] = { ...bosses[2]!, taunt: 'Ta mạnh hơn cả Goku.' };
    const scriptures = [...VOLUME_2.scriptures];
    scriptures[1] = {
      ...scriptures[1]!,
      text: `${scriptures[1]!.text} Doraemon.`,
    };

    const issues = issuesFor({ ...VOLUME_2, bosses, scriptures });

    expect(issues).toContain(
      `${LABEL}: journey data contains the banned term "goku"`,
    );
    expect(issues).toContain(`${LABEL}: content contains the banned term "doraemon"`);
  });
});
