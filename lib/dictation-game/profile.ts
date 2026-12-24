/**
 * Tây Du Ký dictation-game profile and reward engine (v1.32, issues
 * #118/#119).
 *
 * Pure TypeScript: the profile lives globally (not per video), the dictation
 * diff stays the source of truth, and nothing here touches Chrome, React or
 * storage. `applyDictationGameCheck` is the single seam: profile + checked
 * result in, next profile + reward event out.
 *
 * Rules kept from v1.31 (the orb layer is gone):
 * - level N needs `100 + (N - 1) * 50` XP to reach N + 1, capped at 99;
 * - a gain can cross several levels, a loss drops at most one level and
 *   clamps XP at 0 for the new level; positive XP is discarded at 99;
 * - sentence XP is `correct * 10 + near * 4 - missing * 10 - wrong * 10 -
 *   extras * 5`; a perfect sentence adds 50; a defeated boss adds 100;
 * - a surviving boss counterattacks: a positive delta becomes negative and an
 *   already negative delta doubles;
 * - streak increments at accuracy >= 0.8 and resets below it; `bestStreak`
 *   keeps the maximum.
 *
 * Journey: one check advances one tribulation (0–81); every ninth is the
 * chapter boss; at 81 the journey stops until prestige. Each run plays the
 * volume `min(runs + 1, count)`; a run past the last volume replays it and
 * opens only that volume's ngộ/page ids not stored yet (#142), so a fully
 * collected volume opens nothing. Opening the ngộ line and the scripture
 * page is the content slice's job; this engine keeps the `scriptures`/`ngos`
 * collections intact across checks and prestige.
 */

import { dictationRightWords, type DictationResult } from '../dictation';
import {
  dictationGameBattleAdapterForVolume,
  type DictationGameBattleAdapter,
  type DictationGameBattleResolution,
} from './battle';
import {
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  chapterNumberForTribulation,
} from './cadence';
import type {
  DictationGameNgoId,
  DictationGameScriptureId,
} from './data';
import {
  DICTATION_GAME_MAX_LEVEL,
  DICTATION_GAME_PROFILE_VERSION,
} from './manifest';
import {
  dictationGameVolumeForProfile,
  type DictationGameVolume,
} from './volume';

export { DICTATION_GAME_MAX_LEVEL, DICTATION_GAME_PROFILE_VERSION };

/** Perfect sentence bonus on top of the sentence XP. */
export const DICTATION_GAME_PERFECT_XP = 50;
/** Defeated chapter-boss bonus. */
export const DICTATION_GAME_BOSS_XP = 100;
/** Accuracy needed to extend the streak. */
export const DICTATION_GAME_STREAK_ACCURACY = 0.8;

export const DICTATION_GAME_DAMAGE_PER_CORRECT = 10;
export const DICTATION_GAME_DAMAGE_PER_NEAR = 4;
export const DICTATION_GAME_HP_PER_WORD = 8;
export const DICTATION_GAME_PENALTY_PER_MISSING = 10;
export const DICTATION_GAME_PENALTY_PER_WRONG = 10;
export const DICTATION_GAME_PENALTY_PER_EXTRA = 5;

/** Accumulated journey state; global across videos and panel restarts. */
export type DictationGameJourney = {
  /** Completed tribulations in the current run, 0–81. */
  tribulation: number;
  /** Completed runs; prestige increments it. */
  runs: number;
  /**
   * Opened scripture page ids of every volume (`chapter-1`…`chapter-9`,
   * `final`; `q2-chapter-1`…, `q2-final`), kept across runs.
   */
  scriptures: string[];
  /** Opened ngộ line ids (`ngo-1`…`ngo-81`, `q2-ngo-1`…), kept across runs. */
  ngos: string[];
};

export type DictationGameProfile = {
  version: 1;
  level: number;
  /** XP progress inside the current level, never lifetime XP. */
  xp: number;
  streak: number;
  bestStreak: number;
  totalSentences: number;
  totalPerfect: number;
  journey: DictationGameJourney;
  updatedAt: number;
};

/**
 * The checked diff the engine consumes. `ignoredExtras` never reaches this
 * type, so edge bleed tolerated by Nghe chép cannot break a perfect sentence;
 * a forgiven word of the sentence itself does (`edgeForgiven`).
 */
export type DictationGameCheckedResult = Pick<
  DictationResult,
  | 'correct'
  | 'near'
  | 'missing'
  | 'wrong'
  | 'total'
  | 'extras'
  | 'edgeForgiven'
>;

/** The one way a panel or app hands a diff to the game. */
export function dictationGameCheckedResult(
  result: DictationResult,
): DictationGameCheckedResult {
  return {
    correct: result.correct,
    near: result.near,
    missing: result.missing,
    wrong: result.wrong,
    total: result.total,
    extras: result.extras,
    ...(result.edgeForgiven ? { edgeForgiven: true } : {}),
  };
}

export type DictationGameBattle = DictationGameBattleResolution & {
  damage: number;
  hp: number;
  defeated: boolean;
};

export type DictationGameReward = {
  /** Sentence XP before the perfect/boss bonuses and the counterattack. */
  baseXp: number;
  /** Final XP delta applied to the profile (negative after counterattack). */
  xpDelta: number;
  perfect: boolean;
  accuracy: number;
  streak: number;
  bestStreak: number;
  levelsGained: number;
  levelsLost: number;
  /** Completed tribulations after this check (0–81). */
  tribulation: number;
  /** Current chapter after this check (1–9). */
  chapter: number;
  /** Encounter for this check; null once the journey is complete. */
  battle: DictationGameBattle | null;
  /** True only when the foe was a chapter boss and it fell. */
  bossDefeated: boolean;
  /** Newly opened ngộ line, or null when it was already in `journey.ngos`. */
  ngoId: DictationGameNgoId | null;
  /**
   * Newly opened scripture page, or null when nothing new was stored. The
   * `final` page wins at 81 when the chapter-9 boss also falls.
   */
  scriptureId: DictationGameScriptureId | null;
};

export type DictationGameCheck = {
  profile: DictationGameProfile;
  reward: DictationGameReward;
};

export type DictationGameCheckOptions = {
  /** Injected clock; defaults to `Date.now()` for callers in the panel. */
  now?: number;
  /** Defaults to the Tây Du Ký adapter on the run's volume. */
  battleAdapter?: DictationGameBattleAdapter;
  /**
   * The volume list the run's volume is picked from; defaults to the shipped
   * `DICTATION_GAME_VOLUMES`. Tests inject a longer list.
   */
  volumes?: readonly DictationGameVolume[];
};

export type DictationGameXpChange = {
  level: number;
  xp: number;
  levelsGained: number;
  levelsLost: number;
};

/** A fresh profile: level 1, no streak, journey at 0, empty collections. */
export function createDefaultDictationGameProfile(
  now = Date.now(),
): DictationGameProfile {
  return {
    version: DICTATION_GAME_PROFILE_VERSION,
    level: 1,
    xp: 0,
    streak: 0,
    bestStreak: 0,
    totalSentences: 0,
    totalPerfect: 0,
    journey: {
      tribulation: 0,
      runs: 0,
      scriptures: [],
      ngos: [],
    },
    updatedAt: now,
  };
}

/** XP needed to move from `level` to `level + 1`. */
export function dictationGameXpForNextLevel(level: number): number {
  const clamped = Math.min(
    DICTATION_GAME_MAX_LEVEL,
    Math.max(1, Math.trunc(level)),
  );
  return 100 + (clamped - 1) * 50;
}

/** Right words (`dictationRightWords`) over graded words. */
export function dictationGameAccuracy(
  result: Pick<DictationResult, 'correct' | 'near' | 'total'>,
): number {
  return result.total > 0 ? dictationRightWords(result) / result.total : 0;
}

export function isPerfectDictationResult(
  result: DictationGameCheckedResult,
): boolean {
  return (
    result.total > 0 &&
    result.correct === result.total &&
    result.near === 0 &&
    result.missing === 0 &&
    result.wrong === 0 &&
    result.extras.length === 0 &&
    result.edgeForgiven !== true
  );
}

/** `correct * 10 + near * 4 - missing * 10 - wrong * 10 - extras * 5`. */
export function dictationGameSentenceDelta(
  result: DictationGameCheckedResult,
): number {
  return (
    result.correct * DICTATION_GAME_DAMAGE_PER_CORRECT +
    result.near * DICTATION_GAME_DAMAGE_PER_NEAR -
    result.missing * DICTATION_GAME_PENALTY_PER_MISSING -
    result.wrong * DICTATION_GAME_PENALTY_PER_WRONG -
    result.extras.length * DICTATION_GAME_PENALTY_PER_EXTRA
  );
}

/**
 * Apply an XP delta. Positive XP can cross several levels and is discarded
 * at level 99; a loss drops at most one level and clamps XP to 0.
 */
export function applyDictationGameXp(
  level: number,
  xp: number,
  delta: number,
): DictationGameXpChange {
  let nextLevel = Math.min(
    DICTATION_GAME_MAX_LEVEL,
    Math.max(1, Math.trunc(level)),
  );
  let nextXp = Math.max(0, Math.trunc(xp));
  let levelsGained = 0;
  let levelsLost = 0;

  if (delta > 0) {
    nextXp += Math.trunc(delta);
    while (nextLevel < DICTATION_GAME_MAX_LEVEL) {
      const requirement = dictationGameXpForNextLevel(nextLevel);
      if (nextXp < requirement) {
        break;
      }
      nextXp -= requirement;
      nextLevel += 1;
      levelsGained += 1;
    }
    if (nextLevel === DICTATION_GAME_MAX_LEVEL) {
      // v1.31 decision: positive XP is discarded at the cap; a later loss can
      // still drop a level.
      nextXp = 0;
    }
    return { level: nextLevel, xp: nextXp, levelsGained, levelsLost };
  }

  if (delta < 0) {
    nextXp += Math.trunc(delta);
    if (nextXp < 0) {
      if (nextLevel > 1) {
        nextLevel -= 1;
        levelsLost = 1;
      }
      nextXp = 0;
    }
  }

  return { level: nextLevel, xp: nextXp, levelsGained, levelsLost };
}

function resolveBattle(
  adapter: DictationGameBattleAdapter,
  input: {
    tribulation: number;
    accuracy: number;
    damage: number;
    hp: number;
  },
): DictationGameBattle {
  const resolution = adapter.resolveBattle(input);
  return {
    ...resolution,
    damage: input.damage,
    hp: input.hp,
    defeated: input.hp > 0 && input.damage >= input.hp,
  };
}

/**
 * Apply one counted check. Retry/reveal/skip/empty input never reaches here:
 * the panel hook dedupes by video + segment and only forwards a first check.
 */
export function applyDictationGameCheck(
  profile: DictationGameProfile,
  result: DictationGameCheckedResult,
  options: DictationGameCheckOptions = {},
): DictationGameCheck {
  const now = options.now ?? Date.now();
  // The run's volume supplies the boss and the reward ids; `runs` alone picks
  // it, so no stored field tracks the volume.
  const volume = dictationGameVolumeForProfile(profile, options.volumes);
  const adapter =
    options.battleAdapter ?? dictationGameBattleAdapterForVolume(volume);

  const perfect = isPerfectDictationResult(result);
  const accuracy = dictationGameAccuracy(result);
  const baseXp = dictationGameSentenceDelta(result);

  const journeyComplete =
    profile.journey.tribulation >= DICTATION_GAME_JOURNEY_TRIBULATIONS;
  const tribulation = journeyComplete
    ? DICTATION_GAME_JOURNEY_TRIBULATIONS
    : profile.journey.tribulation + 1;

  let battle: DictationGameBattle | null = null;
  if (!journeyComplete) {
    battle = resolveBattle(adapter, {
      tribulation,
      accuracy,
      damage:
        result.correct * DICTATION_GAME_DAMAGE_PER_CORRECT +
        result.near * DICTATION_GAME_DAMAGE_PER_NEAR,
      hp: result.total * DICTATION_GAME_HP_PER_WORD,
    });
  }

  let xpDelta = baseXp + (perfect ? DICTATION_GAME_PERFECT_XP : 0);
  if (battle?.foe.kind === 'boss') {
    if (battle.defeated) {
      xpDelta += DICTATION_GAME_BOSS_XP;
    } else if (xpDelta > 0) {
      xpDelta = -xpDelta;
    } else if (xpDelta < 0) {
      xpDelta *= 2;
    }
  }

  const streak =
    accuracy >= DICTATION_GAME_STREAK_ACCURACY ? profile.streak + 1 : 0;
  const bestStreak = Math.max(profile.bestStreak, streak);
  const xpChange = applyDictationGameXp(profile.level, profile.xp, xpDelta);

  // Reward unlocks, all from the run's volume: every counted check opens its
  // ngộ line; a fallen chapter boss opens that chapter page; check 81 always
  // opens the final page. Only ids not stored yet open, on any run: a replay
  // (prestige or a run past the last volume) collects what the player is
  // still missing and never re-opens a held page; insertion order is kept.
  const chapterNumber = chapterNumberForTribulation(tribulation);
  const ngoId: DictationGameNgoId | null =
    volume.ngos[tribulation - 1]?.id ?? null;
  const ngoNew = ngoId !== null && !profile.journey.ngos.includes(ngoId);
  const ngos = ngoNew
    ? [...profile.journey.ngos, ngoId]
    : profile.journey.ngos;
  const bossDefeated = battle?.foe.kind === 'boss' && battle.defeated;

  let scriptures = profile.journey.scriptures;
  let scriptureId: DictationGameScriptureId | null = null;
  if (bossDefeated) {
    const chapterId = volume.scriptures.find(
      (scripture) => scripture.chapter === chapterNumber,
    )?.id;
    if (chapterId !== undefined && !scriptures.includes(chapterId)) {
      scriptures = [...scriptures, chapterId];
      scriptureId = chapterId;
    }
  }
  if (tribulation >= DICTATION_GAME_JOURNEY_TRIBULATIONS) {
    const finalId = volume.final.id;
    if (!scriptures.includes(finalId)) {
      scriptures = [...scriptures, finalId];
      scriptureId = finalId;
    }
  }

  return {
    profile: {
      ...profile,
      level: xpChange.level,
      xp: xpChange.xp,
      streak,
      bestStreak,
      totalSentences: profile.totalSentences + 1,
      totalPerfect: profile.totalPerfect + (perfect ? 1 : 0),
      journey: {
        ...profile.journey,
        tribulation,
        scriptures,
        ngos,
      },
      updatedAt: now,
    },
    reward: {
      baseXp,
      xpDelta,
      perfect,
      accuracy,
      streak,
      bestStreak,
      levelsGained: xpChange.levelsGained,
      levelsLost: xpChange.levelsLost,
      tribulation,
      chapter: chapterNumberForTribulation(tribulation),
      battle,
      bossDefeated,
      ngoId: ngoNew ? ngoId : null,
      scriptureId,
    },
  };
}

/**
 * Thỉnh Kinh is offered only once the current run reached tribulation 81.
 * Checks after 81 do not advance the journey, so the profile stays eligible
 * until the learner starts a new run.
 */
export function canPrestigeDictationGameProfile(
  profile: DictationGameProfile,
): boolean {
  return profile.journey.tribulation >= DICTATION_GAME_JOURNEY_TRIBULATIONS;
}

/**
 * Thỉnh Kinh: start the next run at tribulation 1. Level, XP, streak and the
 * opened scriptures/ngộ lines survive; `runs` increments.
 */
export function prestigeDictationGameProfile(
  profile: DictationGameProfile,
  now = Date.now(),
): DictationGameProfile {
  return {
    ...profile,
    journey: {
      ...profile.journey,
      tribulation: 0,
      runs: profile.journey.runs + 1,
    },
    updatedAt: now,
  };
}

/**
 * Xoá hành trình: wipe the whole game profile. Dictation sessions, drafts and
 * video progress live elsewhere and are untouched.
 */
export function resetDictationGameProfile(
  now = Date.now(),
): DictationGameProfile {
  return createDefaultDictationGameProfile(now);
}
