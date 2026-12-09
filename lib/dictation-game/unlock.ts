/**
 * Hidden journey unlock for the Tây Du Ký game (v1.32.1).
 *
 * The trigger is the existing `RIFFECHO!` Nghe chép bypass, typed as the
 * answer in the dictation card; there is no code field in Settings. A matched
 * bypass opens the whole journey: all nine chapters count as completed, all
 * nine chapter pages plus the final summary are stored, and all 81 ngộ lines
 * are opened. It never touches level, XP, streak, runs, totals or the
 * panel-session dedupe set, and it adds no storage key, permission or
 * outbound path.
 *
 * Pure data + pure transform: the profile patch is deterministic and testable
 * without Chrome, React or storage. The code phrase itself lives in
 * `lib/dictation.ts` (`DICTATION_BYPASS_PHRASE`) so the hidden feature has one
 * source of truth.
 */

import {
  DICTATION_GAME_CHAPTER_SCRIPTURES,
  DICTATION_GAME_FINAL_SCRIPTURE,
  DICTATION_GAME_NGOS,
} from './content';
import { DICTATION_GAME_JOURNEY_TRIBULATIONS } from './journey';
import type { DictationGameProfile } from './profile';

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
