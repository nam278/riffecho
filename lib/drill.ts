/**
 * Pure one-sentence drill state machine (design spec §8.4, v1.33).
 *
 * Flow:
 *   idle -> listening -> recording -> reviewing -> next
 *
 * The card is one sentence: the learner may hear the sample and record in any
 * order, retry over the same take, or skip/advance. The reducer only owns riff
 * navigation and mic recovery; recording, playback and persistence stay in the
 * side panel.
 *
 * Only the phases that can request the microphone (listening, reviewing)
 * react to `MIC_DENIED`; a denial while the recorder is live arrives as a take
 * failure, and one from idle/next/recording is stale and ignored. A denied mic
 * lands in `error` and `MIC_GRANTED` resumes listening/reviewing only.
 * `REARM` recovers a take that failed after `RECORD_START` (empty/zero-size
 * data, device error): it keeps the riff and lands in `reviewing` when a
 * previously saved take survives, otherwise back in `listening`, so the card's
 * actions never dead-end. Cancel and video changes reset everything.
 */

export type DrillPhase =
  | 'idle'
  | 'listening'
  | 'recording'
  | 'reviewing'
  | 'next'
  | 'error';

export type DrillError = 'mic-denied';

export type DrillState = {
  phase: DrillPhase;
  /** Riff currently under the drill. */
  riffId: string | null;
  /** Suggested next riff after a saved take; null when there is none. */
  nextRiffId: string | null;
  error: DrillError | null;
  /** Phase to resume after a recoverable error. */
  resumePhase: DrillPhase | null;
};

export type DrillEvent =
  | { type: 'SELECT_RIFF'; riffId: string }
  | { type: 'RECORD_START' }
  | { type: 'TAKE_READY' }
  | { type: 'REARM'; hasTake: boolean }
  | { type: 'NEXT'; nextRiffId?: string }
  | { type: 'CANCEL' }
  | { type: 'VIDEO_CHANGED' }
  | { type: 'MIC_DENIED' }
  | { type: 'MIC_GRANTED' };

/**
 * Phases that can request the microphone: an armed take and the review of a
 * saved take (Thử lại). A denial anywhere else is stale and must not hijack the
 * flow; while `recording`, a denial reaches the reducer as a failed take
 * (`REARM`), never as `MIC_DENIED`.
 */
const MIC_REQUEST_PHASES: ReadonlySet<DrillPhase> = new Set<DrillPhase>([
  'listening',
  'reviewing',
]);

export function createDrillState(): DrillState {
  return {
    phase: 'idle',
    riffId: null,
    nextRiffId: null,
    error: null,
    resumePhase: null,
  };
}

/**
 * Reduces one drill event. Invalid or out-of-order events are ignored and
 * return the same state object, so UI code can dispatch optimistically.
 */
export function drillReduce(state: DrillState, event: DrillEvent): DrillState {
  switch (event.type) {
    case 'SELECT_RIFF': {
      const riffId = event.riffId.trim();
      // Do not swap the riff while the recorder owns the current take.
      if (riffId === '' || state.phase === 'recording') {
        return state;
      }
      return { ...createDrillState(), phase: 'listening', riffId };
    }

    case 'RECORD_START':
      return state.phase === 'listening' || state.phase === 'reviewing'
        ? { ...state, phase: 'recording', error: null }
        : state;

    case 'TAKE_READY':
      return state.phase === 'recording'
        ? { ...state, phase: 'reviewing', error: null }
        : state;

    case 'REARM':
      // A take failed after RECORD_START (empty/zero-size data, device error).
      // Keep the riff; a surviving saved take stays reviewable.
      return state.phase === 'recording'
        ? {
            ...state,
            phase: event.hasTake ? 'reviewing' : 'listening',
            error: null,
            resumePhase: null,
          }
        : state;

    case 'NEXT':
      return state.phase === 'reviewing'
        ? {
            ...state,
            phase: 'next',
            nextRiffId: event.nextRiffId?.trim() || null,
          }
        : state;

    case 'CANCEL':
      return state.phase === 'idle' ? state : createDrillState();

    case 'VIDEO_CHANGED':
      return createDrillState();

    case 'MIC_DENIED':
      return MIC_REQUEST_PHASES.has(state.phase)
        ? {
            ...state,
            phase: 'error',
            error: 'mic-denied',
            resumePhase: state.phase,
          }
        : state;

    case 'MIC_GRANTED':
      if (state.phase !== 'error') {
        return state;
      }
      return {
        ...state,
        phase:
          state.resumePhase === 'listening' ||
          state.resumePhase === 'reviewing'
            ? state.resumePhase
            : 'idle',
        error: null,
        resumePhase: null,
      };
  }
}
