/**
 * Local demo unlock for the Tây Du Ký game (v1.32.1).
 *
 * Entering the code in Settings opens the whole journey for review: all nine
 * chapters count as completed, all nine chapter pages plus the final summary
 * are stored, and all 81 ngộ lines are opened. It never touches level, XP,
 * streak, runs, totals or the panel-session dedupe set, and it adds no storage
 * key, permission or outbound path.
 *
 * Pure data + pure transform: the code check and the profile patch are
 * deterministic and testable without Chrome, React or storage.
 */

import {
  DICTATION_GAME_CHAPTER_SCRIPTURES,
  DICTATION_GAME_FINAL_SCRIPTURE,
  DICTATION_GAME_NGOS,
} from './content';
import { DICTATION_GAME_JOURNEY_TRIBULATIONS } from './journey';
import type { DictationGameProfile } from './profile';

/**
 * The demo code. Accents, case and separators are ignored, so "Tàng Kinh",
 * "tang-kinh" and "TANGKINH" all match.
 */
export const DICTATION_GAME_UNLOCK_CODE = 'tangkinh';

/** Case/accent/spacing-insensitive form used for the comparison. */
export function normalizeDictationGameUnlockCode(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function isDictationGameUnlockCode(input: string): boolean {
  return (
    normalizeDictationGameUnlockCode(input) === DICTATION_GAME_UNLOCK_CODE
  );
}

/**
 * Open the whole collection without touching the player's progress stats.
 * Tribulation lands on 81 so every chapter is passed and Thỉnh Kinh becomes
 * available; the collections are rebuilt in canonical content order, which
 * also makes the transform idempotent.
 */
export function unlockAllDictationGameProfile(
  profile: DictationGameProfile,
  now = Date.now(),
): DictationGameProfile {
  return {
    ...profile,
    journey: {
      ...profile.journey,
      tribulation: DICTATION_GAME_JOURNEY_TRIBULATIONS,
      scriptures: [
        ...DICTATION_GAME_CHAPTER_SCRIPTURES.map((page) => page.id),
        DICTATION_GAME_FINAL_SCRIPTURE.id,
      ],
      ngos: DICTATION_GAME_NGOS.map((ngo) => ngo.id),
    },
    updatedAt: now,
  };
}
