/**
 * Stage timing for the Tây Du Ký HUD (v1.32, issue #121).
 *
 * The latest reward decides one beat. After `DICTATION_GAME_STAGE_BATTLE_MS`
 * the stage returns to the upcoming foe, so a defeated chapter boss does not
 * stay on screen while the next chapter starts. The sequence counter restarts
 * the CSS animation for every new reward. No rAF loop.
 */

import { useEffect, useState } from 'react';

import type { DictationGameReward } from '@/lib/dictation-game';

import {
  DICTATION_GAME_STAGE_BATTLE_MS,
  DICTATION_GAME_STAGE_IDLE,
  dictationGameStageBeat,
  type DictationGameStageBeat,
} from '../stage';

type StageState = {
  reward: DictationGameReward | null;
  seq: number;
  battleVisible: boolean;
};

export type DictationGameStageController = {
  beat: DictationGameStageBeat;
  seq: number;
  /** True while the just-resolved battle owns the stage. */
  battleVisible: boolean;
};

export function useDictationGameStage(
  reward: DictationGameReward | null,
): DictationGameStageController {
  // A stage mounted with an older reward (mode switch, reopened panel) shows
  // the upcoming foe instead of replaying an animation from the past.
  const [state, setState] = useState<StageState>(() => ({
    reward,
    seq: 0,
    battleVisible: false,
  }));

  if (state.reward !== reward) {
    setState({
      reward,
      seq: state.seq + 1,
      battleVisible: reward !== null,
    });
  }

  useEffect(() => {
    if (!state.battleVisible) {
      return;
    }
    const timer = setTimeout(() => {
      setState((current) =>
        current.battleVisible
          ? { ...current, battleVisible: false }
          : current,
      );
    }, DICTATION_GAME_STAGE_BATTLE_MS);
    return () => clearTimeout(timer);
  }, [state.battleVisible, state.seq]);

  return {
    beat: state.battleVisible
      ? dictationGameStageBeat(state.reward)
      : DICTATION_GAME_STAGE_IDLE,
    seq: state.seq,
    battleVisible: state.battleVisible,
  };
}
