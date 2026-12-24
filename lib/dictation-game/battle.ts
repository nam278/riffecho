/**
 * Battle maths of one counted sentence (ticket H1, owner 2026-12-24).
 *
 * A chapter has eight minions and one boss. A minion lasts one sentence: it
 * falls from half right and runs away below that, and the journey moves on
 * either way. A boss has 400 HP that carries over until it falls; every
 * sentence takes at least 20 of it, more with accuracy and combo. Nothing
 * ever hits back.
 */

import type { DictationGameFoe } from './journey';
import {
  DICTATION_GAME_BOSS_MIN_DAMAGE,
  type DictationGameSkill,
} from './play';

/** Share of right words that beats a minion. */
export const DICTATION_GAME_MINION_ACCURACY = 0.5;
/** Combo counted by the damage multiplier: +5% each, up to this many. */
export const DICTATION_GAME_DAMAGE_COMBO_CAP = 10;

export type DictationGameBossHit = {
  damage: number;
  /** Combo bonus, doubled by Phân Thân: 1 to 3. */
  multiplier: number;
  hpBefore: number;
  hpAfter: number;
  hpMax: number;
};

export type DictationGameBattle = {
  foe: DictationGameFoe;
  /** `hit`: the boss still stands. `fled`: a minion ran away. */
  outcome: 'defeated' | 'hit' | 'fled';
  /** Null for a minion, which has no HP. */
  boss: DictationGameBossHit | null;
};

/** `combo` is the combo after the sentence. */
export function dictationGameBossDamage(
  accuracy: number,
  combo: number,
  skill: DictationGameSkill | null,
): { damage: number; multiplier: number } {
  const twentieths = 20 + Math.min(combo, DICTATION_GAME_DAMAGE_COMBO_CAP);
  const clone = skill === 'clone' ? 2 : 1;
  // Whole twentieths keep the product exact until the one rounding.
  const damage = Math.max(
    DICTATION_GAME_BOSS_MIN_DAMAGE,
    Math.round((100 * accuracy * twentieths) / 20),
  );
  return { damage: damage * clone, multiplier: (twentieths * clone) / 20 };
}
