/**
 * Tàng Kinh Các share-card model for mobile (P3 #180, spec §6.6/§8.8) —
 * ported verbatim from the extension's `features/dictation-game/share.ts`
 * (boundaries keep mobile imports to `@riff/lib/*` and
 * `@riff/components/*`; the final-status
 * helpers come from the library view-model port and the quyển label from
 * the journey view-model):
 *
 * Pure subject mapping and filenames for the local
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
  type DictationGameTier,
} from '@riff/lib/dictation-game';

import { dictationGameVolumeLabel } from '@/state/journey-view';
import { dictationGameFinalStatusLine } from '@/state/library-view';

export {
  DICTATION_GAME_SHARE_HEIGHT,
  DICTATION_GAME_SHARE_WIDTH,
} from '@riff/components/game/share-canvas';

export const DICTATION_GAME_SHARE_ACTION = 'Chia sẻ';
export { DICTATION_GAME_SHARE_BRAND } from '@riff/components/game/share-canvas';
export { wrapShareText, type DictationGameShareTextBlock } from '@riff/lib/share-text';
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
  /** The card's tier; only a ngộ card has one. */
  tier?: DictationGameTier;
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
  /** Null while locked. */
  tier?: DictationGameTier | null;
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
    tier: source.tier ?? 'common',
  };
}
