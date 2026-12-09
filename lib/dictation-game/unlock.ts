/**
 * Hidden journey commands for the Tây Du Ký game (v1.32.1).
 *
 * The triggers are the hidden Nghe chép phrases typed as the answer in the
 * dictation card; there is no code field in Settings. `RIFFECHO_PERFECT`
 * opens the whole journey: all nine chapters count as completed, all nine
 * chapter pages plus the final summary are stored, and all 81 ngộ lines are
 * opened. `RIFFECHO_BOSS` moves the journey to just before the next chapter
 * boss without granting the skipped pages/ngộ. Neither touches level, XP,
 * streak, runs, totals or the panel-session dedupe set, and they add no
 * storage key, permission or outbound path.
 *
 * Pure data + pure transforms: both profile patches are deterministic and
 * testable without Chrome, React or storage. The phrases themselves live in
 * `lib/dictation.ts` so the hidden feature has one source of truth.
 */

import {
  DICTATION_GAME_CHAPTER_SCRIPTURES,
  DICTATION_GAME_FINAL_SCRIPTURE,
  DICTATION_GAME_NGOS,
} from './content';
import {
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
} from './journey';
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

/**
 * Move the journey to just before the next chapter boss, so the next counted
 * check faces that boss: 8, 17, 26 … 80. The previous chapters are skipped
 * without granting their pages/ngộ (that is what `RIFFECHO_PERFECT` is for).
 * At 81 there is no next boss, so the profile is returned unchanged; already
 * sitting on a boss boundary is also idempotent.
 */
export function jumpDictationGameProfileToNextBoss(
  profile: DictationGameProfile,
  now = Date.now(),
): DictationGameProfile {
  const completed = Number.isFinite(profile.journey.tribulation)
    ? Math.min(
        DICTATION_GAME_JOURNEY_TRIBULATIONS,
        Math.max(0, Math.trunc(profile.journey.tribulation)),
      )
    : 0;
  if (completed >= DICTATION_GAME_JOURNEY_TRIBULATIONS) {
    // Nothing follows Linh Sơn; normalize a corrupt over-81 value once.
    if (
      profile.journey.tribulation === DICTATION_GAME_JOURNEY_TRIBULATIONS
    ) {
      return profile;
    }
    return {
      ...profile,
      journey: {
        ...profile.journey,
        tribulation: DICTATION_GAME_JOURNEY_TRIBULATIONS,
      },
      updatedAt: now,
    };
  }
  const nextBoss =
    (Math.floor(completed / DICTATION_GAME_TRIBULATIONS_PER_CHAPTER) + 1) *
    DICTATION_GAME_TRIBULATIONS_PER_CHAPTER;
  const target = nextBoss - 1;
  if (target === profile.journey.tribulation) {
    return profile;
  }
  return {
    ...profile,
    journey: {
      ...profile.journey,
      tribulation: target,
    },
    updatedAt: now,
  };
}
