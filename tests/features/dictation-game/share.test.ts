import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_SHARE_BRAND,
} from '@/features/dictation-game/copy';
import {
  DICTATION_GAME_SHARE_HEIGHT,
  DICTATION_GAME_SHARE_WIDTH,
  dictationGameShareNgoCard,
  dictationGameSharePageCard,
  wrapShareText,
} from '@/features/dictation-game/share';
import {
  DICTATION_GAME_CHAPTER_SCRIPTURES,
  dictationGameScripturePage,
} from '@/lib/dictation-game';

const chapterOne = dictationGameScripturePage('chapter-1')!;
const finalPage = dictationGameScripturePage('final')!;

/** One character is ten units wide, so widths are easy to reason about. */
const measure = (text: string) => text.length * 10;

describe('share card portrait size', () => {
  it('is the 1080×1350 portrait from the spec', () => {
    expect(DICTATION_GAME_SHARE_WIDTH).toBe(1080);
    expect(DICTATION_GAME_SHARE_HEIGHT).toBe(1350);
  });

  it('prints only the local brand footer, never a URL', () => {
    expect(DICTATION_GAME_SHARE_BRAND).toBe('RiffEcho · Nghe chép');
    expect(DICTATION_GAME_SHARE_BRAND).not.toMatch(/https?:|www\./);
  });
});

describe('share card subjects', () => {
  it('maps a chapter page to stamp, title, moral and filename', () => {
    const card = dictationGameSharePageCard(chapterOne, []);

    expect(card).toMatchObject({
      kind: 'chapter',
      filename: 'riffecho-chang-1.png',
      stamp: 'Chặng 1 · Thạch Hầu Xuất Thế',
      title: 'Kinh Thử Việc',
      body: chapterOne.moral,
      note: null,
    });
  });

  it('maps a final page with the partial completeness line', () => {
    const scriptures = ['chapter-1', 'chapter-3', 'final'];
    const card = dictationGameSharePageCard(finalPage, scriptures);

    expect(card).toMatchObject({
      kind: 'final',
      filename: 'riffecho-tong-ket.png',
      stamp: 'Tổng kết · 81 kiếp nạn',
      title: 'Chân Kinh Tổng Kết',
      body: finalPage.moral,
    });
    expect(card.note).toContain('Còn thiếu 7 trang');
    expect(card.note).toContain('chặng 2 (Ngũ Hành Sơn)');
  });

  it('marks the final card complete when all nine chapter pages exist', () => {
    const card = dictationGameSharePageCard(
      finalPage,
      DICTATION_GAME_CHAPTER_SCRIPTURES.map((scripture) => scripture.id),
    );

    expect(card.note).toBe('Đủ 9/9 trang chặng — bản đầy đủ.');
  });

  it("judges q2-final against Quyển 2's pages, never Quyển 1's", () => {
    const quyen2Final = dictationGameScripturePage('q2-final')!;
    const quyen1Pages = [
      ...DICTATION_GAME_CHAPTER_SCRIPTURES.map((scripture) => scripture.id),
      'final',
    ];

    const partial = dictationGameSharePageCard(quyen2Final, [
      ...quyen1Pages,
      'q2-chapter-1',
    ]);
    expect(partial).toMatchObject({
      kind: 'final',
      title: 'Chân Kinh Đủ Chỉ Tiêu',
      body: quyen2Final.moral,
    });
    expect(partial.note).toContain('Còn thiếu 8 trang');
    expect(partial.note).toContain('chặng 2 (Tỳ Bà Động)');

    const complete = dictationGameSharePageCard(
      quyen2Final,
      Array.from({ length: 9 }, (_, index) => `q2-chapter-${index + 1}`),
    );
    expect(complete.note).toBe('Đủ 9/9 trang chặng — bản đầy đủ.');
    // Quyển 1's summary stays partial with only Quyển 2 pages stored.
    expect(
      dictationGameSharePageCard(
        finalPage,
        Array.from({ length: 9 }, (_, index) => `q2-chapter-${index + 1}`),
      ).note,
    ).toContain('Còn thiếu 9 trang');
  });

  it('maps an opened ngộ line with chapter context and filename', () => {
    const card = dictationGameShareNgoCard({
      volume: 1,
      tribulation: 42,
      chapter: 5,
      chapterName: 'Hỏa Diệm Sơn',
      opened: true,
      text: 'Deadline giống như mây: lúc bạn nhìn thấy thì nó đã ở trên đầu rồi.',
    });

    expect(card).toEqual({
      kind: 'ngo',
      filename: 'riffecho-ngo-42.png',
      stamp: 'Ngộ #42 · Chặng 5',
      title: 'Hỏa Diệm Sơn',
      body: 'Deadline giống như mây: lúc bạn nhìn thấy thì nó đã ở trên đầu rồi.',
      note: null,
      tier: 'common',
    });
  });

  it('never builds a card for a locked or empty ngộ line', () => {
    const source = {
      volume: 1,
      tribulation: 42,
      chapter: 5,
      chapterName: 'Hỏa Diệm Sơn',
      opened: true,
      text: 'Một dòng ngộ.',
    };

    expect(
      dictationGameShareNgoCard({ ...source, opened: false, text: null }),
    ).toBeNull();
    expect(dictationGameShareNgoCard({ ...source, text: null })).toBeNull();
    expect(dictationGameShareNgoCard({ ...source, text: '   ' })).toBeNull();
    expect(dictationGameShareNgoCard({ ...source, tribulation: 0 })).toBeNull();
  });
});

describe('share card quyển', () => {
  const q2Chapter = dictationGameScripturePage('q2-chapter-1')!;
  const q2Final = dictationGameScripturePage('q2-final')!;

  it('names Quyển 2 in the stamp and the file of a chapter page', () => {
    const card = dictationGameSharePageCard(q2Chapter, []);

    expect(card).toMatchObject({
      kind: 'chapter',
      filename: 'riffecho-q2-chang-1.png',
      stamp: 'Quyển 2 · Chặng 1 · Bình Đỉnh Sơn',
      title: q2Chapter.title,
    });
  });

  it('names Quyển 2 on its summary card and file', () => {
    const card = dictationGameSharePageCard(q2Final, ['q2-chapter-1']);

    expect(card).toMatchObject({
      kind: 'final',
      filename: 'riffecho-q2-tong-ket.png',
      stamp: 'Quyển 2 · Tổng kết · 81 kiếp nạn',
    });
    expect(card.note).toContain('Còn thiếu 8 trang');
  });

  it('names Quyển 2 on a ngộ card and file', () => {
    const card = dictationGameShareNgoCard({
      volume: 2,
      tribulation: 7,
      chapter: 1,
      chapterName: 'Bình Đỉnh Sơn',
      opened: true,
      text: 'Một dòng ngộ.',
    });

    expect(card).toMatchObject({
      filename: 'riffecho-q2-ngo-7.png',
      stamp: 'Quyển 2 · Ngộ #7 · Chặng 1',
    });
  });

  it('names Quyển 3 in the stamp and the file of a chapter page', () => {
    const chapter = dictationGameScripturePage('q3-chapter-9')!;
    const card = dictationGameSharePageCard(chapter, []);

    expect(card).toMatchObject({
      kind: 'chapter',
      filename: 'riffecho-q3-chang-9.png',
      stamp: 'Quyển 3 · Chặng 9 · Kinh Cức Lĩnh',
      title: chapter.title,
    });
  });

  it("names Quyển 3 on its summary card and judges it against Quyển 3's pages", () => {
    const final = dictationGameScripturePage('q3-final')!;
    // Every Quyển 1 and Quyển 2 page is open; Quyển 3's own summary is partial.
    const card = dictationGameSharePageCard(final, [
      ...Array.from({ length: 9 }, (_, index) => `chapter-${index + 1}`),
      ...Array.from({ length: 9 }, (_, index) => `q2-chapter-${index + 1}`),
      'q3-chapter-1',
    ]);

    expect(card).toMatchObject({
      kind: 'final',
      filename: 'riffecho-q3-tong-ket.png',
      stamp: 'Quyển 3 · Tổng kết · 81 kiếp nạn',
    });
    expect(card.note).toContain('Còn thiếu 8 trang');
  });

  it('names Quyển 3 on a ngộ card and file', () => {
    const card = dictationGameShareNgoCard({
      volume: 3,
      tribulation: 12,
      chapter: 2,
      chapterName: 'Hoàng Hoa Quán',
      opened: true,
      text: 'Một dòng ngộ.',
    });

    expect(card).toMatchObject({
      filename: 'riffecho-q3-ngo-12.png',
      stamp: 'Quyển 3 · Ngộ #12 · Chặng 2',
    });
  });

  it('keeps every Quyển 1 stamp and file name as they were', () => {
    expect(dictationGameSharePageCard(chapterOne, [])).toMatchObject({
      filename: 'riffecho-chang-1.png',
      stamp: 'Chặng 1 · Thạch Hầu Xuất Thế',
    });
    expect(dictationGameSharePageCard(finalPage, [])).toMatchObject({
      filename: 'riffecho-tong-ket.png',
      stamp: 'Tổng kết · 81 kiếp nạn',
    });
    expect(
      dictationGameShareNgoCard({
        volume: 1,
        tribulation: 3,
        chapter: 1,
        chapterName: 'Thạch Hầu Xuất Thế',
        opened: true,
        text: 'Một dòng ngộ.',
      }),
    ).toMatchObject({
      filename: 'riffecho-ngo-3.png',
      stamp: 'Ngộ #3 · Chặng 1',
    });
  });
});

describe('share card text wrapping', () => {
  it('returns no lines for empty or whitespace-only text', () => {
    expect(wrapShareText('', 100, 3, measure)).toEqual({
      lines: [],
      truncated: false,
    });
    expect(wrapShareText('   \n  ', 100, 3, measure)).toEqual({
      lines: [],
      truncated: false,
    });
  });

  it('wraps at word boundaries and keeps every line inside the width', () => {
    const block = wrapShareText('một hai ba bốn năm sáu', 70, 4, measure);

    expect(block).toEqual({
      lines: ['một hai', 'ba bốn', 'năm sáu'],
      truncated: false,
    });
    for (const line of block.lines) {
      expect(measure(line)).toBeLessThanOrEqual(70);
    }
  });

  it('trims to the last line and appends an ellipsis when over the cap', () => {
    const block = wrapShareText('một hai ba bốn năm sáu bảy', 70, 2, measure);

    expect(block).toEqual({
      lines: ['một hai', 'ba bốn…'],
      truncated: true,
    });
    expect(measure(block.lines.at(-1)!)).toBeLessThanOrEqual(70);
  });

  it('cuts the truncated line back so the ellipsis still fits', () => {
    const block = wrapShareText('aa bb cc dd ee ff gg hh', 50, 1, measure);

    expect(block.truncated).toBe(true);
    expect(block.lines).toHaveLength(1);
    expect(block.lines[0]!.endsWith('…')).toBe(true);
    expect(measure(block.lines[0]!)).toBeLessThanOrEqual(50);
  });

  it('keeps exactly-maxLines text whole without an ellipsis', () => {
    const block = wrapShareText('một hai ba bốn năm sáu bảy', 70, 4, measure);

    expect(block).toEqual({
      lines: ['một hai', 'ba bốn', 'năm sáu', 'bảy'],
      truncated: false,
    });
  });

  it('honours explicit line breaks as paragraph starts', () => {
    const block = wrapShareText('một hai\nba bốn', 200, 4, measure);

    expect(block).toEqual({
      lines: ['một hai', 'ba bốn'],
      truncated: false,
    });
  });

  it('hard-breaks a single token wider than the card', () => {
    const block = wrapShareText('abcdefghij', 40, 4, measure);

    expect(block.lines).toEqual(['abcd', 'efgh', 'ij']);
    expect(block.truncated).toBe(false);
    for (const line of block.lines) {
      expect(measure(line)).toBeLessThanOrEqual(40);
    }
  });
});

describe('the tier of a shared ngộ card', () => {
  const source = {
    volume: 1,
    tribulation: 5,
    chapter: 1,
    chapterName: 'Thạch Hầu Xuất Thế',
    opened: true,
    text: 'Một dòng ngộ.',
  };

  it('travels with the card, Thường when none is named', () => {
    expect(
      dictationGameShareNgoCard({ ...source, tier: 'epic' })?.tier,
    ).toBe('epic');
    expect(dictationGameShareNgoCard(source)?.tier).toBe('common');
  });
});
