/**
 * Persisted progress actions: load readiness, active riff, take attempts and
 * the manual A/B range.
 */

import type { StoreApi } from 'zustand';

import { nextAttemptState } from '../rules';
import { pickActiveSegmentId } from './initial';
import type { RiffActions, RiffStore } from './types';

type Set = StoreApi<RiffStore>['setState'];
type Get = StoreApi<RiffStore>['getState'];

type ProgressActions = Pick<
  RiffActions,
  'setProgress' | 'progressFailed' | 'recordTakeAttempt'
>;

export function createProgressActions(set: Set, get: Get): ProgressActions {
  return {
    setProgress(progress) {
      const state = get();
      const activeSegmentId = state.segments
        ? pickActiveSegmentId(state.segments, progress.activeSegmentId)
        : progress.activeSegmentId;
      set({
        progress: {
          ...progress,
          activeSegmentId,
          lastOpenedAt: Date.now(),
        },
        progressReady: true,
        activeSegmentId,
      });
    },

    progressFailed() {
      set({ progressReady: false });
    },

    /**
     * The recorder calls this once per saved take. It only bumps `attempts`;
     * the legacy `good`/`again` status and `goodCount` are left untouched.
     */
    recordTakeAttempt(segmentId) {
      const state = get();
      if (!segmentId) {
        return;
      }
      const next = nextAttemptState(
        state.progress.riffState[segmentId],
        Date.now(),
      );
      set({
        progress: {
          ...state.progress,
          riffState: {
            ...state.progress.riffState,
            [segmentId]: next,
          },
          lastOpenedAt: Date.now(),
        },
      });
    },
  };
}
