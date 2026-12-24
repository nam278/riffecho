/**
 * Battle-stage beat for the Tây Du Ký HUD (v1.32, issue #121; ticket H1).
 *
 * Pure: the latest `DictationGameReward` is the only input, so React never
 * re-derives the engine's damage or defeat rules. The stage renders one beat
 * per counted check: the player strikes, a minion runs away, or the final
 * victory pose. Nothing ever hits the player. CSS owns all motion; reduced
 * motion keeps the stamp and pose.
 */

import type { DictationGameReward } from '@/lib/dictation-game';

import {
  DICTATION_GAME_STAMP,
  type DictationGameStamp,
} from './copy';

export type DictationGameStageTurn = 'idle' | 'player' | 'fled' | 'victory';

export type DictationGameStagePose =
  | 'idle'
  | 'attack'
  | 'hurt'
  | 'defeat'
  | 'victory';

export type DictationGameStageBeat = {
  turn: DictationGameStageTurn;
  playerPose: DictationGameStagePose;
  foePose: DictationGameStagePose;
  /** Static stamp; also the reduced-motion fallback. */
  stamp: DictationGameStamp | null;
  /** HP a boss just lost, floating over it. */
  damageText: string | null;
  foeHit: boolean;
  foeDefeated: boolean;
  /** True only when the fallen foe was a chapter boss. */
  bossDefeated: boolean;
};

/**
 * How long the stage keeps the resolved encounter before returning to the
 * upcoming foe. Shared with the banner scheduler so the boss intro waits for
 * the minion fight to settle.
 */
export const DICTATION_GAME_STAGE_BATTLE_MS = 1500;

export const DICTATION_GAME_STAGE_IDLE: DictationGameStageBeat = {
  turn: 'idle',
  playerPose: 'idle',
  foePose: 'idle',
  stamp: null,
  damageText: null,
  foeHit: false,
  foeDefeated: false,
  bossDefeated: false,
};

/**
 * One beat per reward. `battle === null` means the journey is complete at
 * Linh Sơn.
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

  const { outcome, boss } = reward.battle;

  if (outcome === 'fled') {
    return {
      ...DICTATION_GAME_STAGE_IDLE,
      turn: 'fled',
      stamp: DICTATION_GAME_STAMP.fled,
    };
  }

  const defeated = outcome === 'defeated';
  return {
    ...DICTATION_GAME_STAGE_IDLE,
    turn: 'player',
    playerPose: 'attack',
    foePose: defeated ? 'defeat' : 'hurt',
    stamp: reward.bossDefeated
      ? DICTATION_GAME_STAMP.bossDefeat
      : DICTATION_GAME_STAMP.playerAttack,
    damageText: boss === null ? null : `-${boss.damage}`,
    foeHit: true,
    foeDefeated: defeated,
    bossDefeated: reward.bossDefeated,
  };
}
