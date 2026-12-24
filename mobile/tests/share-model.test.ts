import { describe, expect, it } from 'vitest';

import { dictationGameScripturePage } from '@riff/lib/dictation-game';

import {
  DICTATION_GAME_SHARE_BRAND,
  DICTATION_GAME_SHARE_HEIGHT,
  DICTATION_GAME_SHARE_WIDTH,
  wrapShareText,
} from '@riff/lib/share-text';
import {
  dictationGameNgoShareLabel,
  dictationGameShareNgoCard,
  dictationGameSharePageCard,
} from '@/game/share-model';

function page(id: string) {
  const found = dictationGameScripturePage(
    id as Parameters<typeof dictationGameScripturePage>[0],
  );
  if (found === null) throw new Error(`unknown scripture id ${id}`);
  return found;
}

/** Monospace measure: 10px per char — keeps wrapping cases exact. */
const measure10 = (text: string) => text.length * 10;

describe('share card portrait', () => {
  it('is the 1080×1350 portrait and stamps the local brand footer', () => {
    expect(DICTATION_GAME_SHARE_WIDTH).toBe(1080);
    expect(DICTATION_GAME_SHARE_HEIGHT).toBe(1350);
    expect(DICTATION_GAME_SHARE_BRAND).toBe('RiffEcho · Nghe chép');
    expect(DICTATION_GAME_SHARE_BRAND).not.toContain('http');
  });
});

describe('dictationGameSharePageCard', () => {
  it('Quyển 1 chapter: unprefixed stamp + file, moral body', () => {
    const card = dictationGameSharePageCard(page('chapter-1'), ['chapter-1']);
    expect(card.kind).toBe('chapter');
    expect(card.filename).toBe('riffecho-chang-1.png');
    expect(card.stamp).toMatch(/^Chặng 1 · /);
    expect(card.title.length).toBeGreaterThan(0);
    expect(card.body.length).toBeGreaterThan(0);
    expect(card.note).toBeNull();
  });

  it('Quyển 2/3 chapters get the quyển stamp and q-prefixed file', () => {
    const q2 = dictationGameSharePageCard(page('q2-chapter-3'), []);
    expect(q2.filename).toBe('riffecho-q2-chang-3.png');
    expect(q2.stamp).toMatch(/^Quyển 2 · Chặng 3 · /);

    const q3 = dictationGameSharePageCard(page('q3-chapter-9'), []);
    expect(q3.filename).toBe('riffecho-q3-chang-9.png');
    expect(q3.stamp).toMatch(/^Quyển 3 · Chặng 9 · /);
  });

  it('final card: partial line names missing chapters of its own quyển', () => {
    const card = dictationGameSharePageCard(page('final'), ['chapter-1']);
    expect(card.kind).toBe('final');
    expect(card.filename).toBe('riffecho-tong-ket.png');
    expect(card.stamp).toBe('Tổng kết · 81 kiếp nạn');
    expect(card.note).toContain('Còn thiếu 8 trang');
  });

  it('final card complete when all nine chapter pages are held', () => {
    const all = Array.from({ length: 9 }, (_, i) => `chapter-${i + 1}`);
    const card = dictationGameSharePageCard(page('final'), all);
    expect(card.note).toBe('Đủ 9/9 trang chặng — bản đầy đủ.');
  });

  it('q2-final is judged against Quyển 2 pages, never Quyển 1', () => {
    const q1All = Array.from({ length: 9 }, (_, i) => `chapter-${i + 1}`);
    const card = dictationGameSharePageCard(page('q2-final'), q1All);
    expect(card.filename).toBe('riffecho-q2-tong-ket.png');
    expect(card.stamp).toBe('Quyển 2 · Tổng kết · 81 kiếp nạn');
    expect(card.note).toContain('Còn thiếu 9 trang');
  });
});

describe('dictationGameShareNgoCard', () => {
  it('maps an opened ngộ line with chapter context and filename', () => {
    const card = dictationGameShareNgoCard({
      volume: 1,
      tribulation: 5,
      chapter: 1,
      chapterName: 'Thạch Hầu Xuất Thế',
      opened: true,
      text: 'Một dòng ngộ mẫu.',
    });
    expect(card).toMatchObject({
      kind: 'ngo',
      filename: 'riffecho-ngo-5.png',
      stamp: 'Ngộ #5 · Chặng 1',
      title: 'Thạch Hầu Xuất Thế',
      body: 'Một dòng ngộ mẫu.',
      note: null,
    });
    expect(dictationGameNgoShareLabel(5)).toBe('Chia sẻ dòng ngộ #5');
  });

  it('prefixed quyển stamps and files from Quyển 2', () => {
    const card = dictationGameShareNgoCard({
      volume: 2,
      tribulation: 12,
      chapter: 2,
      chapterName: 'Tỳ Bà Động',
      opened: true,
      text: 'Ngộ quyển hai.',
    });
    expect(card?.filename).toBe('riffecho-q2-ngo-12.png');
    expect(card?.stamp).toBe('Quyển 2 · Ngộ #12 · Chặng 2');
  });

  it('never builds a card for a locked or empty ngộ line', () => {
    const base = {
      volume: 1,
      tribulation: 3,
      chapter: 1,
      chapterName: 'Thạch Hầu Xuất Thế',
    };
    expect(
      dictationGameShareNgoCard({ ...base, opened: false, text: 'x' }),
    ).toBeNull();
    expect(
      dictationGameShareNgoCard({ ...base, opened: true, text: null }),
    ).toBeNull();
    expect(
      dictationGameShareNgoCard({ ...base, opened: true, text: '  ' }),
    ).toBeNull();
    expect(
      dictationGameShareNgoCard({ ...base, opened: true, text: 'x', tribulation: 82 }),
    ).toBeNull();
    expect(
      dictationGameShareNgoCard({
        ...base,
        chapterName: '',
        opened: true,
        text: 'x',
      }),
    ).toBeNull();
  });
});

describe('wrapShareText', () => {
  it('returns no lines for empty or whitespace-only text', () => {
    expect(wrapShareText('', 100, 3, measure10)).toEqual({
      lines: [],
      truncated: false,
    });
    expect(wrapShareText('  \n ', 100, 3, measure10).lines).toEqual([]);
  });

  it('wraps at word boundaries inside the width', () => {
    const block = wrapShareText('aa bb cc dd', 50, 5, measure10);
    expect(block.truncated).toBe(false);
    expect(block.lines.every((line) => measure10(line) <= 50)).toBe(true);
    expect(block.lines.join(' ')).toBe('aa bb cc dd');
  });

  it('truncates past maxLines with an ellipsis inside the width', () => {
    const block = wrapShareText('aa bb cc dd ee ff gg', 50, 2, measure10);
    expect(block.lines).toHaveLength(2);
    expect(block.truncated).toBe(true);
    expect(block.lines[1]?.endsWith('…')).toBe(true);
    expect(block.lines.every((line) => measure10(line) <= 50)).toBe(true);
  });

  it('honours explicit line breaks as paragraph starts', () => {
    const block = wrapShareText('aa bb\ncc dd', 100, 5, measure10);
    expect(block.lines[0]).toBe('aa bb');
    expect(block.lines[1]).toBe('cc dd');
  });

  it('hard-breaks a single token wider than the card', () => {
    const block = wrapShareText('abcdefghij', 30, 10, measure10);
    expect(block.lines.every((line) => measure10(line) <= 30)).toBe(true);
    expect(block.lines.join('')).toBe('abcdefghij');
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
