/**
 * Turn-based battle adapter (v1.32, issues #118/#119).
 *
 * The adapter is pure and replaces only two decisions: which foe a
 * tribulation faces and which side takes the turn. Damage, boss HP and the
 * journey cadence stay in the engine, so a future ghost/PvP adapter can swap
 * the foe and turn without forking the HUD or the profile math.
 *
 * Turn threshold: accuracy > 50% the player attacks, < 50% the foe attacks,
 * exactly 50% is a draw. Accuracy is `correct / total`; near misses are not
 * correct words.
 */

import {
  bossForTribulation,
  minionForTribulation,
  type DictationGameFoe,
} from './journey';

export type DictationGameTurn = 'player' | 'boss' | 'draw';

export const DICTATION_GAME_TURN_THRESHOLD = 0.5;

export type DictationGameBattleAdapterInput = {
  /** The tribulation that was just completed, 1-based (1–81). */
  tribulation: number;
  /** `correct / total` for the checked sentence. */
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
    return 'boss';
  }
  return 'draw';
}

export function dictationGameFoeForTribulation(
  tribulation: number,
): DictationGameFoe {
  const boss = bossForTribulation(tribulation);
  if (boss !== null) {
    return { kind: 'boss', ...boss };
  }
  return { kind: 'minion', ...minionForTribulation(tribulation) };
}

/** The ship-ready Tây Du Ký adapter; the default for every check. */
export const DICTATION_GAME_DEFAULT_BATTLE_ADAPTER: DictationGameBattleAdapter =
  {
    id: 'tay-du-ky',
    resolveBattle: ({ tribulation, accuracy }) => ({
      foe: dictationGameFoeForTribulation(tribulation),
      turn: dictationGameTurnForAccuracy(accuracy),
    }),
  };
