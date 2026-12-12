import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_BANNED_TERMS,
  DICTATION_GAME_BOSSES,
  DICTATION_GAME_CHAPTERS,
  DICTATION_GAME_CHAPTER_SCRIPTURES,
  DICTATION_GAME_COMPANIONS,
  DICTATION_GAME_FINAL_SCRIPTURE,
  DICTATION_GAME_MINIONS,
  DICTATION_GAME_NGOS,
  DICTATION_GAME_NGO_MAX_LENGTH,
  DICTATION_GAME_SCRIPTURE_MORAL_MAX_LENGTH,
  DICTATION_GAME_SCRIPTURE_TEXT_MAX_LENGTH,
  DICTATION_GAME_SCRIPTURE_TEXT_MIN_LENGTH,
  DICTATION_GAME_VOLUME_1,
  dictationGameFinalStatus,
  dictationGameScriptureParagraphs,
  dictationGameNgoForTribulation,
  dictationGameScripturePage,
  validateDictationGameContent,
} from '@/lib/dictation-game';

const VOLUME_1 = DICTATION_GAME_VOLUME_1;

const EXPECTED_TITLES = [
  'Kinh Thử Việc',
  'Kinh Để Mai',
  'Kinh Bao Giờ Cưới',
  'Kinh Đã Xem',
  'Kinh Deadline',
  'Kinh Họ Hàng',
  'Kinh Giả Trân',
  'Kinh Chữa Lành',
  'Kinh Làm Người Lớn',
];

const ALL_CHAPTER_IDS = DICTATION_GAME_CHAPTER_SCRIPTURES.map(
  (scripture) => scripture.id,
);

describe('dictation game content inventory', () => {
  it('ships 81 ngộ lines, 9 chapter pages and 1 final page with clean validation', () => {
    expect(DICTATION_GAME_NGOS).toHaveLength(81);
    expect(DICTATION_GAME_CHAPTER_SCRIPTURES).toHaveLength(9);
    expect(DICTATION_GAME_FINAL_SCRIPTURE.id).toBe('final');
    expect(DICTATION_GAME_NGO_MAX_LENGTH).toBe(110);
    expect(validateDictationGameContent(VOLUME_1)).toEqual([]);
  });

  it('numbers ngộ lines sequentially and places nine in every chapter', () => {
    expect(DICTATION_GAME_NGOS.map((ngo) => ngo.id)).toEqual(
      Array.from({ length: 81 }, (_, index) => `ngo-${index + 1}`),
    );
    expect(DICTATION_GAME_NGOS.map((ngo) => ngo.tribulation)).toEqual(
      Array.from({ length: 81 }, (_, index) => index + 1),
    );

    for (let chapter = 1; chapter <= 9; chapter += 1) {
      const lines = DICTATION_GAME_NGOS.filter(
        (ngo) => ngo.chapter === chapter,
      );
      expect(lines).toHaveLength(9);
      expect(lines.map((ngo) => ngo.tribulation)).toEqual(
        Array.from({ length: 9 }, (_, index) => (chapter - 1) * 9 + index + 1),
      );
    }
  });

  it('keeps every ngộ line short, trimmed and unique', () => {
    const texts = DICTATION_GAME_NGOS.map((ngo) => ngo.text);

    for (const ngo of DICTATION_GAME_NGOS) {
      expect(ngo.text.trim()).toBe(ngo.text);
      expect(ngo.text.length).toBeGreaterThan(10);
      expect(ngo.text.length).toBeLessThanOrEqual(
        DICTATION_GAME_NGO_MAX_LENGTH,
      );
    }
    expect(new Set(texts).size).toBe(texts.length);
  });

  it('keeps every ngộ line inside the 110-character HUD budget', () => {
    for (const ngo of DICTATION_GAME_NGOS) {
      expect(ngo.text.length).toBeLessThanOrEqual(110);
    }
  });

  it('uses the spec chapter titles and writes every page as a short story', () => {
    expect(
      DICTATION_GAME_CHAPTER_SCRIPTURES.map((scripture) => scripture.title),
    ).toEqual(EXPECTED_TITLES);
    expect(
      DICTATION_GAME_CHAPTER_SCRIPTURES.map((scripture) => scripture.chapter),
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(
      DICTATION_GAME_CHAPTER_SCRIPTURES.map((scripture) => scripture.id),
    ).toEqual(ALL_CHAPTER_IDS);

    const pages = [
      ...DICTATION_GAME_CHAPTER_SCRIPTURES,
      DICTATION_GAME_FINAL_SCRIPTURE,
    ];
    for (const page of pages) {
      expect(page.text.trim()).toBe(page.text);
      expect(page.text.length).toBeGreaterThanOrEqual(
        DICTATION_GAME_SCRIPTURE_TEXT_MIN_LENGTH,
      );
      expect(page.text.length).toBeLessThanOrEqual(
        DICTATION_GAME_SCRIPTURE_TEXT_MAX_LENGTH,
      );
      const paragraphs = dictationGameScriptureParagraphs(page.text);
      expect(paragraphs.length).toBeGreaterThanOrEqual(4);
      expect(paragraphs.length).toBeLessThanOrEqual(6);
      expect(page.moral.trim()).toBe(page.moral);
      expect(page.moral.length).toBeGreaterThan(10);
      expect(page.moral.length).toBeLessThanOrEqual(
        DICTATION_GAME_SCRIPTURE_MORAL_MAX_LENGTH,
      );
    }
    expect(new Set(pages.map((page) => page.moral)).size).toBe(pages.length);
  });

  it('splits a story into trimmed paragraphs on blank lines', () => {
    expect(
      dictationGameScriptureParagraphs('  Một.  \n\nHai.\n \n\nBa.\n'),
    ).toEqual(['Một.', 'Hai.', 'Ba.']);
    expect(dictationGameScriptureParagraphs('   ')).toEqual([]);
  });

  it('keeps banned IP terms out of every page and journey string', () => {
    const blob = JSON.stringify({
      ngos: DICTATION_GAME_NGOS,
      scriptures: DICTATION_GAME_CHAPTER_SCRIPTURES,
      final: DICTATION_GAME_FINAL_SCRIPTURE,
      chapters: DICTATION_GAME_CHAPTERS,
      bosses: DICTATION_GAME_BOSSES,
      companions: DICTATION_GAME_COMPANIONS,
      minions: DICTATION_GAME_MINIONS,
    }).toLowerCase();

    expect(DICTATION_GAME_BANNED_TERMS.length).toBeGreaterThanOrEqual(6);
    for (const term of DICTATION_GAME_BANNED_TERMS) {
      expect(blob).not.toContain(term);
    }
  });

  it('resolves ngộ lines and scripture pages by id', () => {
    expect(dictationGameNgoForTribulation(1, VOLUME_1)?.id).toBe('ngo-1');
    expect(dictationGameNgoForTribulation(9, VOLUME_1)?.chapter).toBe(1);
    expect(dictationGameNgoForTribulation(10, VOLUME_1)?.chapter).toBe(2);
    expect(dictationGameNgoForTribulation(81, VOLUME_1)?.chapter).toBe(9);
    expect(dictationGameNgoForTribulation(0, VOLUME_1)).toBeNull();
    expect(dictationGameNgoForTribulation(82, VOLUME_1)).toBeNull();
    expect(dictationGameNgoForTribulation(1.5, VOLUME_1)).toBeNull();

    expect(dictationGameScripturePage('chapter-1')).toMatchObject({
      kind: 'chapter',
      chapter: 1,
      chapterName: 'Thạch Hầu Xuất Thế',
      title: 'Kinh Thử Việc',
    });
    expect(dictationGameScripturePage('chapter-9')).toMatchObject({
      kind: 'chapter',
      chapter: 9,
      chapterName: 'Linh Sơn',
    });
    expect(dictationGameScripturePage('final')).toMatchObject({
      kind: 'final',
      title: DICTATION_GAME_FINAL_SCRIPTURE.title,
    });
    expect(dictationGameScripturePage('chapter-10')).toBeNull();
  });
});

describe('dictation game final page status', () => {
  it('reports every missing chapter before any page opens', () => {
    expect(dictationGameFinalStatus([], VOLUME_1)).toEqual({
      volume: 1,
      complete: false,
      openedChapters: 0,
      missingChapters: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      missingScriptureIds: ALL_CHAPTER_IDS,
    });
  });

  it('ignores the final id and reports opened chapters', () => {
    const status = dictationGameFinalStatus([
      'chapter-1',
      'chapter-3',
      'final',
    ], VOLUME_1);

    expect(status.complete).toBe(false);
    expect(status.openedChapters).toBe(2);
    expect(status.missingChapters).toEqual([2, 4, 5, 6, 7, 8, 9]);
    expect(status.missingScriptureIds).toEqual([
      'chapter-2',
      'chapter-4',
      'chapter-5',
      'chapter-6',
      'chapter-7',
      'chapter-8',
      'chapter-9',
    ]);
  });

  it('is complete when all nine chapter pages are open', () => {
    expect(
      dictationGameFinalStatus([...ALL_CHAPTER_IDS, 'final'], VOLUME_1),
    ).toEqual({
      volume: 1,
      complete: true,
      openedChapters: 9,
      missingChapters: [],
      missingScriptureIds: [],
    });
  });
});

describe('dictation game content validation', () => {
  it('flags missing lines and pages', () => {
    const issues = validateDictationGameContent({
      ...VOLUME_1,
      ngos: DICTATION_GAME_NGOS.slice(0, 80),
      scriptures: DICTATION_GAME_CHAPTER_SCRIPTURES.slice(0, 8),
      final: DICTATION_GAME_FINAL_SCRIPTURE,
    });

    expect(issues).toContain('expected 81 ngộ lines, got 80');
    expect(issues).toContain('expected 9 chapter scriptures, got 8');
  });

  it('flags a broken id, chapter mapping and overlong text', () => {
    const ngos = [...DICTATION_GAME_NGOS];
    ngos[0] = {
      ...ngos[0]!,
      id: 'ngo-2',
      chapter: 3,
      text: 'x'.repeat(DICTATION_GAME_NGO_MAX_LENGTH + 1),
    };
    const scriptures = [...DICTATION_GAME_CHAPTER_SCRIPTURES];
    scriptures[0] = {
      ...scriptures[0]!,
      title: 'Sai tiêu đề',
      text: 'Dragon Ball',
    };

    const issues = validateDictationGameContent({
      ...VOLUME_1,
      ngos,
      scriptures,
      final: DICTATION_GAME_FINAL_SCRIPTURE,
    });

    expect(issues).toContain('ngo-1 must have id ngo-1, got ngo-2');
    expect(issues).toContain('ngo-1 must belong to chapter 1, got 3');
    expect(issues).toContain(
      `ngo-1 must be at most ${DICTATION_GAME_NGO_MAX_LENGTH} characters`,
    );
    expect(issues).toContain('chapter-1 must start with "Kinh "');
    expect(issues).toContain('content contains the banned term "dragon ball"');
  });

  it('flags duplicate ids and duplicate lines', () => {
    const ngos = [...DICTATION_GAME_NGOS];
    ngos[1] = { ...ngos[1]!, id: ngos[0]!.id, text: ngos[0]!.text };

    const issues = validateDictationGameContent({
      ...VOLUME_1,
      ngos,
      scriptures: DICTATION_GAME_CHAPTER_SCRIPTURES,
      final: DICTATION_GAME_FINAL_SCRIPTURE,
    });

    expect(issues).toContain('ngộ ids must be unique');
    expect(issues).toContain('ngộ lines must not repeat');
  });

  it('flags a story that is too short, has too few paragraphs or no moral', () => {
    const scriptures = [...DICTATION_GAME_CHAPTER_SCRIPTURES];
    scriptures[1] = {
      ...scriptures[1]!,
      text: 'Chỉ một đoạn ngắn.',
      moral: ' ',
    };
    const issues = validateDictationGameContent({
      ...VOLUME_1,
      ngos: DICTATION_GAME_NGOS,
      scriptures,
      final: {
        ...DICTATION_GAME_FINAL_SCRIPTURE,
        moral: 'x'.repeat(DICTATION_GAME_SCRIPTURE_MORAL_MAX_LENGTH + 1),
      },
    });

    expect(issues).toContain(
      `chapter-2 must be at least ${DICTATION_GAME_SCRIPTURE_TEXT_MIN_LENGTH} characters`,
    );
    expect(issues).toContain('chapter-2 must have 4–6 paragraphs, got 1');
    expect(issues).toContain('chapter-2 has no moral');
    expect(issues).toContain(
      `final page moral must be at most ${DICTATION_GAME_SCRIPTURE_MORAL_MAX_LENGTH} characters`,
    );
  });

  it('flags an empty final page', () => {
    const issues = validateDictationGameContent({
      ...VOLUME_1,
      ngos: DICTATION_GAME_NGOS,
      scriptures: DICTATION_GAME_CHAPTER_SCRIPTURES,
      final: { ...DICTATION_GAME_FINAL_SCRIPTURE, text: '  ' },
    });

    expect(issues).toContain('final page has no text');
  });
});
