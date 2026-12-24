/**
 * Tây Du Ký dictation-game profile and reward engine (v1.32, issues
 * #118/#119; rules reworked by ticket H1, owner 2026-12-24).
 *
 * Pure TypeScript: the game lives globally (not per video), the dictation
 * diff stays the source of truth, and nothing here touches Chrome, React or
 * storage. `applyDictationGameCheck` is the single seam: journey profile,
 * play state and checked result in, next state plus reward event out.
 *
 * XP only goes up: `(correct + near) * 10`, +50 for a perfect sentence, +100
 * for a beaten boss, +50 for a finished daily quest. Level N needs
 * `100 + (N - 1) * 50` XP to reach N + 1, capped at 99.
 *
 * Combo (`streak`): accuracy >= 0.8 adds one, 0.5 to 0.8 holds it, below 0.5
 * resets it; `bestStreak` keeps the maximum.
 *
 * Journey: a minion check advances one tribulation (0–81). Every ninth is the
 * chapter boss (`battle.ts`), which holds the journey until it falls; its
 * fall opens that tribulation's ngộ and the chapter page, and the fall of the
 * boss of 81 also opens the final page. At 81 the journey stops until
 * prestige. Each run plays the volume `min(runs + 1, count)`; a run past the
 * last volume replays it and opens only that volume's ids not stored yet
 * (#142).
 *
 * Cards: an ngộ is a card of tier Thường, Hiếm (accuracy >= 0.8) or Cực phẩm
 * (perfect). A counted check that opens no new one, at accuracy >= 0.8, lifts
 * one held card a tier: lowest tier first, then the quyển in play, then the
 * lowest number.
 */

import { dictationRightWords, type DictationResult } from '../dictation';
import {
  DICTATION_GAME_MINION_ACCURACY,
  dictationGameBossDamage,
  type DictationGameBattle,
} from './battle';
import {
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  chapterNumberForTribulation,
  isBossTribulation,
} from './cadence';
import type {
  DictationGameNgoId,
  DictationGameScriptureId,
} from './data';
import { foeForTribulation } from './journey';
import {
  DICTATION_GAME_MAX_LEVEL,
  DICTATION_GAME_NGO_IDS,
  DICTATION_GAME_PROFILE_VERSION,
} from './manifest';
import {
  DICTATION_GAME_BOSS_HP,
  DICTATION_GAME_DAYS_IN_WEEK,
  DICTATION_GAME_QUEST_TARGETS,
  DICTATION_GAME_RAGE_MAX,
  DICTATION_GAME_SKILL_COSTS,
  dictationGameCardTier,
  dictationGameDayKey,
  dictationGameQuestsOn,
  type DictationGamePlay,
  type DictationGameQuestId,
  type DictationGameSkill,
  type DictationGameTier,
} from './play';
import {
  dictationGameVolumeForProfile,
  type DictationGameVolume,
} from './volume';

export { DICTATION_GAME_MAX_LEVEL, DICTATION_GAME_PROFILE_VERSION };

/** XP of each right or near word. */
export const DICTATION_GAME_XP_PER_WORD = 10;
/** Perfect sentence bonus on top of the sentence XP. */
export const DICTATION_GAME_PERFECT_XP = 50;
/** Defeated chapter-boss bonus. */
export const DICTATION_GAME_BOSS_XP = 100;
/** Finished daily quest bonus. */
export const DICTATION_GAME_QUEST_XP = 50;
/** Accuracy needed to extend the combo. */
export const DICTATION_GAME_STREAK_ACCURACY = 0.8;
/** Accuracy needed to keep it. */
export const DICTATION_GAME_COMBO_HOLD_ACCURACY = 0.5;

/** Rage from one counted sentence: this share of its accuracy, rounded. */
export const DICTATION_GAME_RAGE_PER_SENTENCE = 15;
export const DICTATION_GAME_RAGE_PERFECT = 5;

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

/** The two stored halves of the game: `game:dictation` and `game:play`. */
export type DictationGameState = {
  profile: DictationGameProfile;
  play: DictationGamePlay;
};

/** The card a counted check earned or improved. */
export type DictationGameCard = {
  id: DictationGameNgoId;
  tier: DictationGameTier;
  change: 'new' | 'lifted';
};

export type DictationGameReward = {
  /** Sentence XP before the perfect, boss and quest bonuses. */
  baseXp: number;
  /** XP added to the profile; never negative. */
  xpDelta: number;
  perfect: boolean;
  accuracy: number;
  /** Right words over graded words: the two numbers `accuracy` divides. */
  words: { right: number; total: number };
  comboBefore: number;
  /** Combo after this check. */
  streak: number;
  bestStreak: number;
  levelsGained: number;
  /** Completed tribulations after this check (0–81). */
  tribulation: number;
  /** Current chapter after this check (1–9). */
  chapter: number;
  /** Encounter for this check; null once the journey is complete. */
  battle: DictationGameBattle | null;
  /** True only when the foe was a chapter boss and it fell. */
  bossDefeated: boolean;
  /** Newly opened ngộ line, or null when nothing new was stored. */
  ngoId: DictationGameNgoId | null;
  /**
   * Newly opened scripture page, or null when nothing new was stored. The
   * `final` page wins when the boss of 81 falls.
   */
  scriptureId: DictationGameScriptureId | null;
  card: DictationGameCard | null;
  rage: { before: number; after: number; gained: number; spent: number };
  /** The armed skill; `used: false` means its rage was kept. */
  skill: { id: DictationGameSkill; used: boolean } | null;
  /** Daily quests this check finished. */
  quests: DictationGameQuestId[];
};

export type DictationGameCheck = DictationGameState & {
  reward: DictationGameReward;
};

export type DictationGameCheckOptions = {
  /** Injected clock; defaults to `Date.now()` for callers in the panel. */
  now?: number;
  /** The skill the learner armed before this check. */
  skill?: DictationGameSkill | null;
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

/** `(correct + near) * 10`; mistakes cost nothing. */
export function dictationGameSentenceXp(
  result: Pick<DictationGameCheckedResult, 'correct' | 'near'>,
): number {
  return (result.correct + result.near) * DICTATION_GAME_XP_PER_WORD;
}

/**
 * Add XP. It can cross several levels and is discarded at level 99; a delta
 * of zero or less changes nothing.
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
      nextXp = 0;
    }
  }

  return { level: nextLevel, xp: nextXp, levelsGained };
}

function comboAfter(combo: number, accuracy: number): number {
  if (accuracy >= DICTATION_GAME_STREAK_ACCURACY) {
    return combo + 1;
  }
  return accuracy >= DICTATION_GAME_COMBO_HOLD_ACCURACY ? combo : 0;
}

const TIERS: readonly DictationGameTier[] = ['common', 'rare', 'epic'];

/** `tier` raised by up to `steps`; Cực phẩm is the top. */
function raised(tier: DictationGameTier, steps: number): DictationGameTier {
  return TIERS[Math.min(TIERS.length - 1, TIERS.indexOf(tier) + steps)]!;
}

/** The held card a lift goes to, or null when all are Cực phẩm. */
function liftCandidate(
  state: DictationGameState,
  volume: DictationGameVolume,
): DictationGameNgoId | null {
  const inPlay = new Set<string>(volume.ngos.map((ngo) => ngo.id));
  const rank = (id: DictationGameNgoId) =>
    TIERS.indexOf(dictationGameCardTier(state.play, id)) * 10_000 +
    (inPlay.has(id) ? 0 : 1_000) +
    DICTATION_GAME_NGO_IDS.indexOf(id);
  let best: DictationGameNgoId | null = null;
  for (const id of state.profile.journey.ngos as DictationGameNgoId[]) {
    if (dictationGameCardTier(state.play, id) === 'epic') continue;
    if (best === null || rank(id) < rank(best)) best = id;
  }
  return best;
}

/**
 * Apply one counted check. Retry/reveal/skip/empty input never reaches here:
 * the panel store dedupes by video + segment and only forwards a first check.
 */
export function applyDictationGameCheck(
  state: DictationGameState,
  result: DictationGameCheckedResult,
  options: DictationGameCheckOptions = {},
): DictationGameCheck {
  const { profile, play } = state;
  const now = options.now ?? Date.now();
  // The run's volume supplies the boss and the reward ids; `runs` alone picks
  // it, so no stored field tracks the volume.
  const volume = dictationGameVolumeForProfile(profile, options.volumes);

  const perfect = isPerfectDictationResult(result);
  const accuracy = dictationGameAccuracy(result);

  // A skill is spent only when this check makes use of it.
  const skill = options.skill ?? null;
  const armed =
    skill !== null && play.rage >= DICTATION_GAME_SKILL_COSTS[skill]
      ? skill
      : null;
  let skillUsed = false;

  const comboBefore = profile.streak;
  let combo = comboAfter(comboBefore, accuracy);
  if (armed === 'shield' && combo < comboBefore) {
    combo = comboBefore;
    skillUsed = true;
  }

  const complete =
    profile.journey.tribulation >= DICTATION_GAME_JOURNEY_TRIBULATIONS;
  const next = complete
    ? DICTATION_GAME_JOURNEY_TRIBULATIONS
    : profile.journey.tribulation + 1;

  let battle: DictationGameBattle | null = null;
  let bossDamage = 0;
  if (!complete) {
    const foe = foeForTribulation(next, volume);
    if (isBossTribulation(next)) {
      if (armed === 'clone') skillUsed = true;
      const { damage, multiplier } = dictationGameBossDamage(
        accuracy,
        combo,
        armed,
      );
      const hpBefore = DICTATION_GAME_BOSS_HP - play.bossDamage;
      const hpAfter = Math.max(0, hpBefore - damage);
      bossDamage = hpAfter === 0 ? 0 : DICTATION_GAME_BOSS_HP - hpAfter;
      battle = {
        foe,
        outcome: hpAfter === 0 ? 'defeated' : 'hit',
        boss: {
          damage,
          multiplier,
          hpBefore,
          hpAfter,
          hpMax: DICTATION_GAME_BOSS_HP,
        },
      };
    } else {
      battle = {
        foe,
        outcome:
          accuracy >= DICTATION_GAME_MINION_ACCURACY ? 'defeated' : 'fled',
        boss: null,
      };
    }
  }

  // Only a standing boss holds the journey.
  const advanced = !complete && battle?.outcome !== 'hit';
  const tribulation = advanced ? next : profile.journey.tribulation;
  const bossDefeated = battle?.boss != null && battle.outcome === 'defeated';

  // Reward unlocks, all from the run's volume. Only ids not stored yet open,
  // on any run; insertion order is kept.
  const opened = advanced ? (volume.ngos[next - 1]?.id ?? null) : null;
  const ngoId =
    opened !== null && !profile.journey.ngos.includes(opened) ? opened : null;
  const ngos =
    ngoId !== null ? [...profile.journey.ngos, ngoId] : profile.journey.ngos;

  let scriptures = profile.journey.scriptures;
  let scriptureId: DictationGameScriptureId | null = null;
  const open = (id: DictationGameScriptureId | undefined) => {
    if (id !== undefined && !scriptures.includes(id)) {
      scriptures = [...scriptures, id];
      scriptureId = id;
    }
  };
  if (bossDefeated) {
    const chapterNumber = chapterNumberForTribulation(next);
    open(
      volume.scriptures.find(
        (scripture) => scripture.chapter === chapterNumber,
      )?.id,
    );
    if (next >= DICTATION_GAME_JOURNEY_TRIBULATIONS) open(volume.final.id);
  }

  // The card: the new ngộ, or else a lift of one already held. Hỏa Nhãn adds
  // one tier to either when there is one to add.
  let card: DictationGameCard | null = null;
  const eyes = armed === 'eyes' ? 1 : 0;
  if (ngoId !== null) {
    const tier = perfect
      ? 'epic'
      : accuracy >= DICTATION_GAME_STREAK_ACCURACY
        ? 'rare'
        : 'common';
    card = { id: ngoId, tier: raised(tier, eyes), change: 'new' };
    if (card.tier !== tier) skillUsed = true;
  } else if (accuracy >= DICTATION_GAME_STREAK_ACCURACY) {
    const id = liftCandidate(state, volume);
    if (id !== null) {
      const held = dictationGameCardTier(play, id);
      card = { id, tier: raised(held, 1 + eyes), change: 'lifted' };
      if (card.tier !== raised(held, 1)) skillUsed = true;
    }
  }
  const tiers =
    card !== null && card.tier !== 'common'
      ? { ...play.tiers, [card.id]: card.tier }
      : play.tiers;

  const spent =
    armed !== null && skillUsed ? DICTATION_GAME_SKILL_COSTS[armed] : 0;
  const rage = Math.min(
    DICTATION_GAME_RAGE_MAX,
    play.rage -
      spent +
      Math.round(accuracy * DICTATION_GAME_RAGE_PER_SENTENCE) +
      (perfect ? DICTATION_GAME_RAGE_PERFECT : 0),
  );

  const day = dictationGameDayKey(now);
  const studied = play.week.includes(day);
  const before = dictationGameQuestsOn(play, day);
  // Only what today added counts: a held sentence keeps it, a reset drops it.
  const run =
    combo === 0
      ? 0
      : Math.min(
          DICTATION_GAME_QUEST_TARGETS.combo,
          before.run + (combo > comboBefore ? 1 : 0),
        );
  const quests = {
    day,
    sentences: Math.min(
      DICTATION_GAME_QUEST_TARGETS.sentences,
      before.sentences + 1,
    ),
    combo: Math.max(before.combo, run),
    run,
    cards: Math.min(
      DICTATION_GAME_QUEST_TARGETS.cards,
      before.cards + (card !== null && card.tier !== 'common' ? 1 : 0),
    ),
  };
  const finished = (
    Object.keys(DICTATION_GAME_QUEST_TARGETS) as DictationGameQuestId[]
  ).filter(
    (id) =>
      before[id] < DICTATION_GAME_QUEST_TARGETS[id] &&
      quests[id] >= DICTATION_GAME_QUEST_TARGETS[id],
  );

  const baseXp = dictationGameSentenceXp(result);
  const xpDelta =
    baseXp +
    (perfect ? DICTATION_GAME_PERFECT_XP : 0) +
    (bossDefeated ? DICTATION_GAME_BOSS_XP : 0) +
    finished.length * DICTATION_GAME_QUEST_XP;
  const xpChange = applyDictationGameXp(profile.level, profile.xp, xpDelta);
  const bestStreak = Math.max(profile.bestStreak, combo);

  return {
    profile: {
      ...profile,
      level: xpChange.level,
      xp: xpChange.xp,
      streak: combo,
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
    play: {
      ...play,
      rage,
      bossDamage,
      tiers,
      days: studied ? play.days : play.days + 1,
      week: studied
        ? play.week
        : [...play.week, day].slice(-DICTATION_GAME_DAYS_IN_WEEK),
      quests,
    },
    reward: {
      baseXp,
      xpDelta,
      perfect,
      accuracy,
      words: {
        right: result.total > 0 ? dictationRightWords(result) : 0,
        total: result.total,
      },
      comboBefore,
      streak: combo,
      bestStreak,
      levelsGained: xpChange.levelsGained,
      tribulation,
      chapter: chapterNumberForTribulation(tribulation),
      battle,
      bossDefeated,
      ngoId,
      scriptureId,
      card,
      rage: {
        before: play.rage,
        after: rage,
        gained: rage - (play.rage - spent),
        spent,
      },
      skill: skill === null ? null : { id: skill, used: skillUsed },
      quests: finished,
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

/** Thỉnh Kinh on both halves: the next run starts with a fresh boss. */
export function prestigeDictationGameState(
  state: DictationGameState,
  now = Date.now(),
): DictationGameState {
  return {
    profile: prestigeDictationGameProfile(state.profile, now),
    play: { ...state.play, bossDamage: 0 },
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
