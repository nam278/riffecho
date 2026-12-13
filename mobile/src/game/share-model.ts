/**
 * Tàng Kinh Các share-card model for mobile (P3 #180, spec §6.6/§8.8) —
 * ported verbatim from the extension's `features/dictation-game/share.ts`
 * (boundaries keep mobile imports to `@riff/lib/*`; the final-status
 * helpers come from the library view-model port and the quyển label from
 * the journey view-model):
 *
 * Pure subject mapping, filenames and canvas text wrapping for the local
 * 1080×1350 PNG. Nothing here is personal data: the card carries a stamp,
 * a title, the scripture tâm pháp (the full story does not fit the card)
 * or the ngộ line and the fixed local brand footer. No URL, no account,
 * no video name.
 */
import {
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  dictationGameFinalStatus,
  dictationGameVolumeByNumber,
  dictationGameVolumeIdPrefix,
  type DictationGameScripturePage,
} from '@riff/lib/dictation-game';

import { dictationGameVolumeLabel } from '@/state/journey-view';
import { dictationGameFinalStatusLine } from '@/state/library-view';

/** Portrait export size: 4:5, the spec's share card. */
export const DICTATION_GAME_SHARE_WIDTH = 1080;
export const DICTATION_GAME_SHARE_HEIGHT = 1350;

export const DICTATION_GAME_SHARE_ACTION = 'Chia sẻ';
export const DICTATION_GAME_SHARE_BRAND = 'RiffEcho · Nghe chép';
export const DICTATION_GAME_SHARE_SUCCESS = 'Đã tạo ảnh chia sẻ.';
export const DICTATION_GAME_SHARE_ERROR =
  'Không xuất được ảnh chia sẻ — thử lại.';

/** Accessible name of the per-line share button: includes the number. */
export function dictationGameNgoShareLabel(tribulation: number): string {
  return `Chia sẻ dòng ngộ #${tribulation}`;
}

export type DictationGameShareCardKind = 'chapter' | 'final' | 'ngo';

export type DictationGameShareCardModel = {
  kind: DictationGameShareCardKind;
  /**
   * Download name only, lowercase ASCII: `riffecho-chang-1.png`; Quyển 2
   * adds its id prefix: `riffecho-q2-chang-1.png`.
   */
  filename: string;
  /** Chapter/tribulation stamp at the top of the card. */
  stamp: string;
  /** Display title (chapter or chapter-name for a ngộ line). */
  title: string;
  /** Scripture or ngộ text, the body of the card. */
  body: string;
  /** Extra final-page completeness line; null on chapter and ngộ cards. */
  note: string | null;
};

/** The opened ngộ line the library hands to the share builder. */
export type DictationGameShareNgoSource = {
  /** Quyển the line belongs to; Quyển 1 keeps the unprefixed stamp/file. */
  volume: number;
  tribulation: number;
  chapter: number;
  chapterName: string;
  /** False for a locked line; such a source can never become a card. */
  opened: boolean;
  /** Null while locked, mirroring the library view model. */
  text: string | null;
};

/**
 * Quyển 1 keeps the stamps and file names it shipped with; later quyển add
 * their name to the stamp and their id prefix (`q2-`) to the file name.
 */
function hasUnprefixedIds(volume: number): boolean {
  return dictationGameVolumeIdPrefix(volume) === '';
}

function volumeStamp(volume: number, stamp: string): string {
  return hasUnprefixedIds(volume)
    ? stamp
    : `${dictationGameVolumeLabel(volume)} · ${stamp}`;
}

function volumeFilename(volume: number, name: string): string {
  return `riffecho-${dictationGameVolumeIdPrefix(volume)}${name}.png`;
}

function chapterStamp(volume: number, chapter: number, chapterName: string): string {
  const heading = `Chặng ${chapter}`;
  return hasUnprefixedIds(volume)
    ? `${heading} · ${chapterName}`
    : `${dictationGameVolumeLabel(volume)} · ${heading} · ${chapterName}`;
}

/**
 * The reader page currently on screen. The final page carries the exact
 * full/partial completeness line the reader shows, derived from the stored
 * `journey.scriptures`.
 */
export function dictationGameSharePageCard(
  page: DictationGameScripturePage,
  scriptures: readonly string[],
): DictationGameShareCardModel {
  if (page.kind === 'final') {
    return {
      kind: 'final',
      filename: volumeFilename(page.volume, 'tong-ket'),
      stamp: volumeStamp(
        page.volume,
        `Tổng kết · ${DICTATION_GAME_JOURNEY_TRIBULATIONS} kiếp nạn`,
      ),
      title: page.title,
      body: page.moral,
      note: dictationGameFinalStatusLine(
        dictationGameFinalStatus(
          scriptures,
          dictationGameVolumeByNumber(page.volume),
        ),
      ),
    };
  }

  return {
    kind: 'chapter',
    filename: volumeFilename(page.volume, `chang-${page.chapter}`),
    stamp: chapterStamp(page.volume, page.chapter, page.chapterName),
    title: page.title,
    body: page.moral,
    note: null,
  };
}

/**
 * One opened ngộ line: stamp `Ngộ #N · Chặng M` (prefixed with the quyển name
 * from Quyển 2), the chapter name as title and the line itself. A locked or
 * empty source returns null so no unopened text can reach the canvas.
 */
export function dictationGameShareNgoCard(
  source: DictationGameShareNgoSource,
): DictationGameShareCardModel | null {
  if (
    !source.opened ||
    source.chapterName.trim().length === 0 ||
    source.text === null ||
    source.text.trim().length === 0 ||
    !Number.isInteger(source.tribulation) ||
    source.tribulation < 1 ||
    source.tribulation > DICTATION_GAME_JOURNEY_TRIBULATIONS
  ) {
    return null;
  }

  return {
    kind: 'ngo',
    filename: volumeFilename(source.volume, `ngo-${source.tribulation}`),
    stamp: volumeStamp(
      source.volume,
      `Ngộ #${source.tribulation} · Chặng ${source.chapter}`,
    ),
    title: source.chapterName,
    body: source.text,
    note: null,
  };
}

export type DictationGameShareTextBlock = {
  lines: string[];
  /** True when at least one word fell past `maxLines` and `…` was added. */
  truncated: boolean;
};

const ELLIPSIS = '…';

function normalizeParagraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((paragraph) => paragraph.trim().replace(/\s+/g, ' '))
    .filter((paragraph) => paragraph.length > 0);
}

/**
 * Greedy word wrap for a canvas line box. Words longer than the whole width
 * are hard-broken by character, and when the text exceeds `maxLines` the last
 * line is trimmed until it plus `…` fits. The caller supplies the measuring
 * function so the helper stays pure and testable without a canvas.
 */
export function wrapShareText(
  text: string,
  maxWidth: number,
  maxLines: number,
  measure: (text: string) => number,
): DictationGameShareTextBlock {
  const paragraphs = normalizeParagraphs(text);
  if (paragraphs.length === 0) {
    return { lines: [], truncated: false };
  }
  if (maxLines <= 0) {
    return { lines: [], truncated: true };
  }

  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(' ');
    for (let index = 0; index < words.length; index += 1) {
      const word = words[index]!;

      // An explicit line break always starts a new line; only later words in
      // the same paragraph may extend it.
      if (index === 0) {
        lines.push(word);
        if (measure(word) > maxWidth) {
          lines.pop();
          hardBreakWord(lines, word, maxWidth, measure);
        }
        continue;
      }

      const current = lines.at(-1) ?? '';
      const candidate = `${current} ${word}`;
      if (measure(candidate) <= maxWidth) {
        lines[lines.length - 1] = candidate;
        continue;
      }
      if (measure(word) <= maxWidth) {
        lines.push(word);
        continue;
      }

      // No line fits the word: hard-break it by characters, keeping at least
      // one character per line even if the box is absurdly narrow.
      hardBreakWord(lines, word, maxWidth, measure);
    }
  }

  if (lines.length <= maxLines) {
    return { lines, truncated: false };
  }

  const kept = lines.slice(0, maxLines);
  kept[kept.length - 1] = ellipsize(kept.at(-1) ?? '', maxWidth, measure);
  return { lines: kept, truncated: true };
}

function hardBreakWord(
  lines: string[],
  word: string,
  maxWidth: number,
  measure: (text: string) => number,
): void {
  let rest = word;
  while (rest.length > 0) {
    let take = rest.length;
    while (take > 0 && measure(rest.slice(0, take)) > maxWidth) {
      take -= 1;
    }
    if (take === 0) {
      take = 1;
    }
    lines.push(rest.slice(0, take));
    rest = rest.slice(take);
  }
}

function ellipsize(
  text: string,
  maxWidth: number,
  measure: (text: string) => number,
): string {
  if (measure(`${text}${ELLIPSIS}`) <= maxWidth) {
    return `${text}${ELLIPSIS}`;
  }
  let keep = text.length;
  while (
    keep > 0 &&
    measure(`${text.slice(0, keep).trimEnd()}${ELLIPSIS}`) > maxWidth
  ) {
    keep -= 1;
  }
  return `${text.slice(0, keep).trimEnd()}${ELLIPSIS}`;
}
