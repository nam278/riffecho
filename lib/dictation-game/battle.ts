/**
 * Turn-based battle adapter (v1.32, issues #118/#119).
 *
 * The adapter is pure and replaces only two decisions: which foe a
 * tribulation faces and which side takes the turn. Damage, boss HP and the
 * journey cadence stay in the engine, so a future ghost/PvP adapter can swap
 * the foe and turn without forking the HUD or the profile math.
 *
 * Turn threshold: accuracy > 50% the player attacks, < 50% the foe attacks,
 * exactly 50% is a draw. Accuracy is `(correct + near) / total`: a near miss
 * is a right word, though it deals less damage and breaks a perfect sentence.
 */

import { foeForTribulation, type DictationGameFoe } from './journey';
import type { DictationGameVolume } from './volume';

export type DictationGameTurn = 'player' | 'foe' | 'draw';

export const DICTATION_GAME_TURN_THRESHOLD = 0.5;

export type DictationGameBattleAdapterInput = {
  /** The tribulation that was just completed, 1-based (1–81). */
  tribulation: number;
  /** `(correct + near) / total` for the checked sentence. */
  accuracy: number;
  /** `correct * 10 + near * 4`. */
  damage: number;
  /** `total * 8`. */
  hp: number;
};

export type DictationGameBattleResolution = {
  foe: DictationGameFoe;
  turn: DictationGameTurn;
};

export interface DictationGameBattleAdapter {
  readonly id: string;
  resolveBattle(
    input: DictationGameBattleAdapterInput,
  ): DictationGameBattleResolution;
}

export function dictationGameTurnForAccuracy(
  accuracy: number,
): DictationGameTurn {
  if (accuracy > DICTATION_GAME_TURN_THRESHOLD) {
    return 'player';
  }
  if (accuracy < DICTATION_GAME_TURN_THRESHOLD) {
    return 'foe';
  }
  return 'draw';
}

/**
 * The ship-ready Tây Du Ký adapter for one volume: the volume's chapter boss on
 * every ninth tribulation, the shared minions otherwise. The engine builds it
 * from the run's volume for every check that brings no custom adapter.
 */
export function dictationGameBattleAdapterForVolume(
  volume: DictationGameVolume,
): DictationGameBattleAdapter {
  return {
    id: 'tay-du-ky',
    resolveBattle: ({ tribulation, accuracy }) => ({
      foe: foeForTribulation(tribulation, volume),
      turn: dictationGameTurnForAccuracy(accuracy),
    }),
  };
}
