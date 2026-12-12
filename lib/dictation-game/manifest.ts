/**
 * Text-free manifest of the Tây Du Ký game: the volume count, the stored-id
 * scheme and the id lists a stored profile may hold.
 *
 * Depends only on `cadence.ts` (numbers) and type-only imports, so
 * `lib/storage.ts` (bundled into the background worker and the content
 * scripts) can validate a stored profile without pulling any quyển story text
 * through the `lib/dictation-game` barrel. `tests/lib/dictation-game/manifest`
 * pins these lists to the real volume data, and `tests/lib/storage-bundle`
 * pins that storage stays text-free.
 */

import {
  DICTATION_GAME_CHAPTER_COUNT,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
} from './cadence';
import type {
  DictationGameChapterScriptureId,
  DictationGameFinalScriptureId,
  DictationGameNgoId,
  DictationGameScriptureId,
  DictationGameVolumeIdPrefix,
} from './data';

/** Profile record version (strict: other versions are dropped on read). */
export const DICTATION_GAME_PROFILE_VERSION = 1;
export const DICTATION_GAME_MAX_LEVEL = 99;

/** Shipped quyển count; pinned to `DICTATION_GAME_VOLUMES.length` by a test. */
export const DICTATION_GAME_VOLUME_COUNT = 2;

/**
 * Stored-id prefix for a volume: Quyển 1 keeps the historical unprefixed ids
 * (`ngo-N`, `chapter-N`, `final`); volume N ≥ 2 uses `qN-` (`q2-ngo-1`…).
 */
export function dictationGameVolumeIdPrefix(
  volumeNumber: number,
): DictationGameVolumeIdPrefix {
  return volumeNumber <= 1 ? '' : `q${Math.trunc(volumeNumber)}-`;
}

function volumeNumbers(): number[] {
  return Array.from({ length: DICTATION_GAME_VOLUME_COUNT }, (_, i) => i + 1);
}

/** `ngo-1`…`ngo-81`, then `q2-ngo-1`… in volume order. */
export const DICTATION_GAME_NGO_IDS: readonly DictationGameNgoId[] =
  volumeNumbers().flatMap((volume) => {
    const prefix = dictationGameVolumeIdPrefix(volume);
    return Array.from(
      { length: DICTATION_GAME_JOURNEY_TRIBULATIONS },
      (_, i): DictationGameNgoId => `${prefix}ngo-${i + 1}`,
    );
  });

/** Per volume: `chapter-1`…`chapter-9` then `final` (prefixed from Quyển 2). */
export const DICTATION_GAME_SCRIPTURE_IDS: readonly DictationGameScriptureId[] =
  volumeNumbers().flatMap((volume) => {
    const prefix = dictationGameVolumeIdPrefix(volume);
    const chapters = Array.from(
      { length: DICTATION_GAME_CHAPTER_COUNT },
      (_, i): DictationGameChapterScriptureId => `${prefix}chapter-${i + 1}`,
    );
    const final: DictationGameFinalScriptureId = `${prefix}final`;
    return [...chapters, final];
  });
