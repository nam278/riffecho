/**
 * React binding for the pure drill reducer (`lib/drill.ts`).
 *
 * The reducer owns navigation and mic recovery; this hook only translates UI
 * signals into events. Recording, playback and persistence stay in the panel.
 */

import { useCallback, useMemo, useReducer } from 'react';

import {
  createDrillState,
  drillReduce,
  type DrillEvent,
  type DrillState,
} from '../../../lib/drill';

export type DrillController = {
  state: DrillState;
  dispatch: (event: DrillEvent) => void;
  /** Select a riff. The sample only plays through `Nghe mẫu`. */
  startRiff: (riffId: string) => void;
  /** Suggest the next riff after a saved take (v1.33). */
  next: (nextRiffId?: string) => void;
  /** Recover a failed take without leaving the armed/reviewing phase. */
  rearm: () => void;
  cancel: () => void;
  videoChanged: () => void;
  micGranted: () => void;
};

export function useDrill(): DrillController {
  const [state, dispatch] = useReducer(drillReduce, undefined, createDrillState);

  const startRiff = useCallback((riffId: string) => {
    dispatch({ type: 'SELECT_RIFF', riffId });
  }, []);

  /**
   * A take can fail after `RECORD_START` (empty recorder data, device error).
   * The pure machine only exposes a recoverable mic error, so re-arm through
   * it: DENIED -> error -> GRANTED returns to `resumePhase` without leaving
   * the riff.
   */
  const rearm = useCallback(() => {
    dispatch({ type: 'MIC_DENIED' });
    dispatch({ type: 'MIC_GRANTED' });
  }, []);

  const next = useCallback((nextRiffId?: string) => {
    dispatch({ type: 'NEXT', nextRiffId });
  }, []);

  const cancel = useCallback(() => {
    dispatch({ type: 'CANCEL' });
  }, []);

  const videoChanged = useCallback(() => {
    dispatch({ type: 'VIDEO_CHANGED' });
  }, []);

  const micGranted = useCallback(() => {
    dispatch({ type: 'MIC_GRANTED' });
  }, []);

  return useMemo(
    () => ({
      state,
      dispatch,
      startRiff,
      next,
      rearm,
      cancel,
      videoChanged,
      micGranted,
    }),
    [
      state,
      startRiff,
      next,
      rearm,
      cancel,
      videoChanged,
      micGranted,
    ],
  );
}
