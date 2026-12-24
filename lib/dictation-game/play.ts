/**
 * The "play" half of the Tây Du Ký game (ticket H1, owner 2026-12-24):
 * rage, the boss's HP, card tiers, study days and the daily quests.
 *
 * It is stored beside the journey under its own key (`game:play`), so
 * `game:dictation` keeps the exact shape an older build reads. Text-free:
 * `lib/storage.ts` imports it, so nothing here may import quyển content.
 */

import type { DictationGameNgoId } from './data';

export const DICTATION_GAME_PLAY_VERSION = 1;

/** A chapter boss's HP; damage carries over until it falls. */
export const DICTATION_GAME_BOSS_HP = 400;
/** A boss loses at least this much on any counted sentence. */
export const DICTATION_GAME_BOSS_MIN_DAMAGE = 20;
export const DICTATION_GAME_RAGE_MAX = 100;
export const DICTATION_GAME_DAYS_IN_WEEK = 7;

/** Hộ Thể, Hỏa Nhãn, Phân Thân. */
export type DictationGameSkill = 'shield' | 'eyes' | 'clone';

export const DICTATION_GAME_SKILL_COSTS: Record<DictationGameSkill, number> = {
  shield: 30,
  eyes: 40,
  clone: 60,
};

/** Thường, Hiếm, Cực phẩm. */
export type DictationGameTier = 'common' | 'rare' | 'epic';

/** Only tiers above Thường are stored. */
export type DictationGameStoredTier = Exclude<DictationGameTier, 'common'>;

export type DictationGameQuestId = 'sentences' | 'combo' | 'cards';

/** 9 câu; combo 5; 3 thẻ Hiếm trở lên. Each pays once a day. */
export const DICTATION_GAME_QUEST_TARGETS: Record<
  DictationGameQuestId,
  number
> = {
  sentences: 9,
  combo: 5,
  cards: 3,
};

/**
 * One day's quest progress. A quest is done, and was paid, once its number
 * reaches the target; the numbers stop there.
 */
export type DictationGameQuests = {
  /** Local date `YYYY-MM-DD` of the progress, null before the first check. */
  day: string | null;
  sentences: number;
  /** Longest combo built that day; yesterday's streak is not counted. */
  combo: number;
  /** The combo built that day and still unbroken. */
  run: number;
  /** New or lifted cards of tier Hiếm or above. */
  cards: number;
};

export type DictationGamePlay = {
  version: 1;
  /** 0–100. */
  rage: number;
  /** Damage already done to the boss in front of the player. */
  bossDamage: number;
  /** Cards above Thường, only for ngộ held in the journey. */
  tiers: Partial<Record<DictationGameNgoId, DictationGameStoredTier>>;
  /** Distinct days with a counted check; never goes down. */
  days: number;
  /** The last seven of those days, oldest first, for the week row. */
  week: string[];
  quests: DictationGameQuests;
};

export function createDefaultDictationGamePlay(): DictationGamePlay {
  return {
    version: DICTATION_GAME_PLAY_VERSION,
    rage: 0,
    bossDamage: 0,
    tiers: {},
    days: 0,
    week: [],
    quests: { day: null, sentences: 0, combo: 0, run: 0, cards: 0 },
  };
}

/** The learner's local calendar date of `now`. */
export function dictationGameDayKey(now: number): string {
  const date = new Date(now);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Today's quest progress; a new day starts from zero. */
export function dictationGameQuestsOn(
  play: DictationGamePlay,
  day: string,
): DictationGameQuests {
  return play.quests.day === day
    ? play.quests
    : { day, sentences: 0, combo: 0, run: 0, cards: 0 };
}

export function dictationGameCardTier(
  play: DictationGamePlay,
  ngoId: DictationGameNgoId,
): DictationGameTier {
  return play.tiers[ngoId] ?? 'common';
}

/** Drop tiers of cards the journey does not hold. */
export function heldDictationGameTiers(
  play: DictationGamePlay,
  heldNgoIds: readonly string[],
): DictationGamePlay {
  const held = new Set(heldNgoIds);
  const entries = Object.entries(play.tiers);
  const kept = entries.filter(([id]) => held.has(id));
  return kept.length === entries.length
    ? play
    : { ...play, tiers: Object.fromEntries(kept) };
}
