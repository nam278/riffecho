/**
 * Hidden journey commands for the Tây Du Ký game (v1.32.1; v1.34 #142).
 *
 * The triggers are the hidden Nghe chép phrases typed as the answer in the
 * dictation card; there is no code field in Settings. `RIFFECHO_PERFECT`
 * opens the whole collection of every shipped volume: the current run lands on
 * 81, and every volume's nine chapter pages, final summary and 81 ngộ lines
 * are stored. `RIFFECHO_BOSS` moves the journey to just before the next
 * chapter boss of the volume in play without granting the skipped
 * pages/ngộ. Neither touches level, XP, streak, runs, totals or the
 * panel-session dedupe set. `RIFFECHO_QUYEN` starts the next volume at once:
 * the same patch as Thỉnh Kinh (`runs + 1`, tribulation 0) without the 81
 * guard, keeping level, XP, streak, totals and every opened id; on the last
 * volume it still adds a run, so the next run replays that volume. The two
 * jumps also drop the damage done to the boss left behind; card tiers, rage
 * and days are never touched, so opened ids arrive as Thường. None of them
 * adds a permission or outbound path.
 *
 * Pure data + pure transforms: every profile patch is deterministic and
 * testable without Chrome, React or storage. The phrases themselves live in
 * `lib/dictation.ts` so the hidden feature has one source of truth.
 */

import {
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
} from './cadence';
import type {
  DictationGameProfile,
  DictationGameState,
} from './profile';
import { dictationGameNgoIds, dictationGameScriptureIds } from './volume';

/**
 * Open the whole collection of every shipped volume without touching the
 * player's progress stats. Tribulation lands on 81 so every chapter of the
 * current volume is passed and Thỉnh Kinh becomes available; the collections
 * are rebuilt in canonical order (volume, then chapter pages, then the final
 * page), which also makes the transform idempotent.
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
      scriptures: dictationGameScriptureIds(),
      ngos: dictationGameNgoIds(),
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

/**
 * Move the journey to the start of run `targetRuns` (tribulation 0) when it is
 * behind it; a profile already at or past that run is returned unchanged. The
 * absolute target makes a replayed `RIFFECHO_QUYEN` idempotent: the panel
 * hook resolves the target once and can re-apply it over a late storage read
 * without skipping a second volume.
 */
export function advanceDictationGameProfileToRun(
  profile: DictationGameProfile,
  targetRuns: number,
  now = Date.now(),
): DictationGameProfile {
  if (profile.journey.runs >= targetRuns) {
    return profile;
  }
  return {
    ...profile,
    journey: {
      ...profile.journey,
      tribulation: 0,
      runs: targetRuns,
    },
    updatedAt: now,
  };
}

/**
 * One hidden command as the panel hook queues and replays it. `volume`
 * (`RIFFECHO_QUYEN`) carries its absolute target run once it has been applied
 * (`targetRuns`, null before), because "next volume" is not idempotent; the
 * other two patches are.
 */
export type DictationGameCommand =
  | { action: 'unlock' }
  | { action: 'boss' }
  | { action: 'volume'; targetRuns: number | null };

export type DictationGameCommandOutcome = {
  /** The same instance when the command changed nothing. */
  state: DictationGameState;
  /** The command with its target pinned; replay this one, not the original. */
  command: DictationGameCommand;
};

/**
 * Apply a hidden command. Re-applying the returned command (over the same
 * state, a later one or a late read of the pre-command one) never moves the
 * journey further, so a queued command can safely run again.
 */
export function applyDictationGameCommand(
  state: DictationGameState,
  command: DictationGameCommand,
  now = Date.now(),
): DictationGameCommandOutcome {
  const outcome = (
    profile: DictationGameProfile,
    bossDamage: number,
    pinned: DictationGameCommand,
  ): DictationGameCommandOutcome => ({
    state:
      profile === state.profile && bossDamage === state.play.bossDamage
        ? state
        : { profile, play: { ...state.play, bossDamage } },
    command: pinned,
  });

  switch (command.action) {
    case 'unlock':
      return outcome(
        unlockAllDictationGameProfile(state.profile, now),
        state.play.bossDamage,
        command,
      );
    case 'boss':
      return outcome(
        jumpDictationGameProfileToNextBoss(state.profile, now),
        0,
        command,
      );
    case 'volume': {
      const targetRuns = command.targetRuns ?? state.profile.journey.runs + 1;
      const profile = advanceDictationGameProfileToRun(
        state.profile,
        targetRuns,
        now,
      );
      return outcome(
        profile,
        // A replay over the run it already reached keeps that run's boss.
        profile === state.profile ? state.play.bossDamage : 0,
        { action: 'volume', targetRuns },
      );
    }
  }
}
