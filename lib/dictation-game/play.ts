/**
 * The "play" half of the Tây Du Ký game (ticket H1, owner 2026-12-24):
 * rage, the boss's HP and card tiers.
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

export type DictationGamePlay = {
  version: 1;
  /** 0–100. */
  rage: number;
  /** Damage already done to the boss in front of the player. */
  bossDamage: number;
  /** Cards above Thường, only for ngộ held in the journey. */
  tiers: Partial<Record<DictationGameNgoId, DictationGameStoredTier>>;
};

export function createDefaultDictationGamePlay(): DictationGamePlay {
  return {
    version: DICTATION_GAME_PLAY_VERSION,
    rage: 0,
    bossDamage: 0,
    tiers: {},
  };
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
