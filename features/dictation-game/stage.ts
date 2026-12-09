/**
 * Battle-stage beat for the Tây Du Ký HUD (v1.32, issue #121).
 *
 * Pure: the latest `DictationGameReward` is the only input, so React never
 * re-derives the engine's turn, damage or defeat rules. The stage renders one
 * beat per counted check: player lunge, foe lunge, a frozen draw or the final
 * victory pose. CSS owns all motion; reduced motion keeps the stamp and pose.
 */

import type { DictationGameReward } from '@/lib/dictation-game';

import {
  DICTATION_GAME_STAMP,
  type DictationGameStamp,
} from './copy';

export type DictationGameStageTurn =
  | 'idle'
  | 'player'
  | 'foe'
  | 'draw'
  | 'victory';

export type DictationGameStagePose =
  | 'idle'
  | 'attack'
  | 'hurt'
  | 'defeat'
  | 'victory';

export type DictationGameDamageTarget = 'player' | 'foe';

export type DictationGameStageBeat = {
  turn: DictationGameStageTurn;
  playerPose: DictationGameStagePose;
  foePose: DictationGameStagePose;
  /** Static stamp; also the reduced-motion fallback. */
  stamp: DictationGameStamp | null;
  /** Floating number, formatted from the reward only. */
  damageText: string | null;
  damageTarget: DictationGameDamageTarget | null;
  playerHit: boolean;
  foeHit: boolean;
  foeDefeated: boolean;
  /** True only when the fallen foe was a chapter boss. */
  bossDefeated: boolean;
};

/**
 * How long the stage keeps the resolved encounter before returning to the
 * upcoming foe. Shared with the banner scheduler so the boss intro waits for
 * the minion's attack to settle.
 */
export const DICTATION_GAME_STAGE_BATTLE_MS = 1500;

export const DICTATION_GAME_STAGE_IDLE: DictationGameStageBeat = {
  turn: 'idle',
  playerPose: 'idle',
  foePose: 'idle',
  stamp: null,
  damageText: null,
  damageTarget: null,
  playerHit: false,
  foeHit: false,
  foeDefeated: false,
  bossDefeated: false,
};

/**
 * One beat per reward. Accuracy decides the turn (owned by the battle
 * adapter); this helper only lays the animation out and formats the floating
 * number. `battle === null` means the journey is complete at Linh Sơn.
 */
export function dictationGameStageBeat(
  reward: DictationGameReward | null,
): DictationGameStageBeat {
  if (reward === null) {
    return DICTATION_GAME_STAGE_IDLE;
  }

  if (reward.battle === null) {
    return {
      ...DICTATION_GAME_STAGE_IDLE,
      turn: 'victory',
      playerPose: 'victory',
    };
  }

  const { battle } = reward;

  if (battle.turn === 'draw') {
    return {
      ...DICTATION_GAME_STAGE_IDLE,
      turn: 'draw',
      stamp: DICTATION_GAME_STAMP.draw,
    };
  }

  if (battle.turn === 'foe') {
    return {
      ...DICTATION_GAME_STAGE_IDLE,
      turn: 'foe',
      playerPose: 'hurt',
      foePose: 'attack',
      stamp: DICTATION_GAME_STAMP.foeAttack,
      damageText:
        reward.xpDelta < 0 ? `-${Math.abs(reward.xpDelta)} XP` : null,
      damageTarget: 'player',
      playerHit: true,
    };
  }

  return {
    ...DICTATION_GAME_STAGE_IDLE,
    turn: 'player',
    playerPose: 'attack',
    foePose: battle.defeated ? 'defeat' : 'hurt',
    stamp: reward.bossDefeated
      ? DICTATION_GAME_STAMP.bossDefeat
      : DICTATION_GAME_STAMP.playerAttack,
    damageText: battle.damage > 0 ? `-${battle.damage}` : null,
    damageTarget: 'foe',
    foeHit: true,
    foeDefeated: battle.defeated,
    bossDefeated: reward.bossDefeated,
  };
}
