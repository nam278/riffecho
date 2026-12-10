import { describe, expect, it } from 'vitest';

import {
  createDrillState,
  drillReduce,
  type DrillEvent,
  type DrillState,
} from '@/lib/drill';

function apply(state: DrillState, ...events: DrillEvent[]): DrillState {
  return events.reduce(drillReduce, state);
}

const selected = (riffId = 'seg_0'): DrillState =>
  apply(createDrillState(), { type: 'SELECT_RIFF', riffId });

const recording = (): DrillState =>
  apply(selected(), { type: 'RECORD_START' });

const reviewing = (): DrillState =>
  apply(recording(), { type: 'TAKE_READY' });

describe('drillReduce', () => {
  it('runs select -> record -> review -> next', () => {
    let state = createDrillState();
    expect(state.phase).toBe('idle');
    expect(state.riffId).toBeNull();

    state = apply(state, { type: 'SELECT_RIFF', riffId: 'seg_1200' });
    expect(state.phase).toBe('listening');
    expect(state.riffId).toBe('seg_1200');

    state = apply(state, { type: 'RECORD_START' });
    expect(state.phase).toBe('recording');

    state = apply(state, { type: 'TAKE_READY' });
    expect(state.phase).toBe('reviewing');

    state = apply(state, { type: 'NEXT', nextRiffId: 'seg_4800' });
    expect(state.phase).toBe('next');
    expect(state.nextRiffId).toBe('seg_4800');
    expect(state.riffId).toBe('seg_1200');

    state = apply(state, { type: 'SELECT_RIFF', riffId: 'seg_4800' });
    expect(state.phase).toBe('listening');
    expect(state.riffId).toBe('seg_4800');
    expect(state.nextRiffId).toBeNull();
  });

  it('records over the same riff from reviewing (Thử lại)', () => {
    const retried = apply(reviewing(), { type: 'RECORD_START' });

    expect(retried.phase).toBe('recording');
    expect(retried.riffId).toBe('seg_0');
  });

  it('clears the next suggestion when another riff is selected', () => {
    const next = apply(reviewing(), { type: 'NEXT', nextRiffId: 'seg_9' });
    const reselected = apply(next, { type: 'SELECT_RIFF', riffId: 'seg_4' });

    expect(reselected.phase).toBe('listening');
    expect(reselected.riffId).toBe('seg_4');
    expect(reselected.nextRiffId).toBeNull();
  });

  it('ignores out-of-order events', () => {
    const idle = createDrillState();
    expect(apply(idle, { type: 'RECORD_START' })).toBe(idle);
    expect(apply(idle, { type: 'TAKE_READY' })).toBe(idle);
    expect(apply(idle, { type: 'NEXT' })).toBe(idle);
    expect(apply(idle, { type: 'SELECT_RIFF', riffId: '   ' })).toBe(idle);

    const listening = selected();
    expect(apply(listening, { type: 'TAKE_READY' })).toBe(listening);
    expect(apply(listening, { type: 'NEXT' })).toBe(listening);

    const recordingState = recording();
    expect(apply(recordingState, { type: 'RECORD_START' })).toBe(
      recordingState,
    );
    expect(
      apply(recordingState, { type: 'SELECT_RIFF', riffId: 'seg_9' }),
    ).toBe(recordingState);

    const reviewingState = reviewing();
    expect(apply(reviewingState, { type: 'TAKE_READY' })).toBe(reviewingState);
  });

  it('cancels mid-drill back to idle', () => {
    const cancelled = apply(reviewing(), { type: 'CANCEL' });

    expect(cancelled).toEqual(createDrillState());
    expect(cancelled.phase).toBe('idle');
  });

  it('keeps cancel a no-op while already idle', () => {
    const idle = createDrillState();

    expect(apply(idle, { type: 'CANCEL' })).toBe(idle);
  });

  it('resets on a video change, including a saved take', () => {
    const changed = apply(reviewing(), { type: 'VIDEO_CHANGED' });

    expect(changed).toEqual(createDrillState());
    expect(changed.riffId).toBeNull();
  });

  it('enters a recoverable error when the mic is denied', () => {
    let state = selected();
    state = apply(state, { type: 'MIC_DENIED' });

    expect(state.phase).toBe('error');
    expect(state.error).toBe('mic-denied');
    expect(state.resumePhase).toBe('listening');
    expect(state.riffId).toBe('seg_0');

    state = apply(state, { type: 'MIC_GRANTED' });
    expect(state.phase).toBe('listening');
    expect(state.error).toBeNull();
    expect(state.resumePhase).toBeNull();
  });

  it('recovers a mic denial from listening or reviewing', () => {
    for (const [start, expected] of [
      [selected(), 'listening'],
      [reviewing(), 'reviewing'],
    ] as const) {
      const denied = apply(start, { type: 'MIC_DENIED' });
      expect(denied.phase).toBe('error');
      expect(denied.resumePhase).toBe(expected);
      expect(apply(denied, { type: 'MIC_GRANTED' }).phase).toBe(expected);
    }
  });

  it('re-arms a failed take back to listening without a saved take', () => {
    let state = recording();
    state = apply(state, { type: 'REARM', hasTake: false });

    expect(state.phase).toBe('listening');
    expect(state.riffId).toBe('seg_0');
    expect(state.error).toBeNull();
    expect(state.resumePhase).toBeNull();

    // The card records again and saves normally: no dead end.
    state = apply(state, { type: 'RECORD_START' });
    state = apply(state, { type: 'TAKE_READY' });
    expect(state.phase).toBe('reviewing');
  });

  it('re-arms a failed retry back to reviewing when the saved take survives', () => {
    const retried = apply(reviewing(), { type: 'RECORD_START' });
    const recovered = apply(retried, { type: 'REARM', hasTake: true });

    expect(recovered.phase).toBe('reviewing');
    expect(recovered.riffId).toBe('seg_0');
    expect(recovered.error).toBeNull();
    expect(recovered.resumePhase).toBeNull();

    // Thử lại again and the shared Câu sau nav both work from the recovered phase.
    expect(apply(recovered, { type: 'RECORD_START' }).phase).toBe('recording');
    expect(
      apply(recovered, { type: 'NEXT', nextRiffId: 'seg_9' }).phase,
    ).toBe('next');
  });

  it('keeps a suggested next riff through a failed retry', () => {
    const withNext: DrillState = { ...recording(), nextRiffId: 'seg_9' };
    const recovered = apply(withNext, { type: 'REARM', hasTake: true });

    expect(recovered.phase).toBe('reviewing');
    expect(recovered.nextRiffId).toBe('seg_9');
  });

  it('ignores a re-arm outside the recording phase', () => {
    const listening = selected();
    expect(apply(listening, { type: 'REARM', hasTake: true })).toBe(listening);

    const reviewingState = reviewing();
    expect(apply(reviewingState, { type: 'REARM', hasTake: false })).toBe(
      reviewingState,
    );
  });

  it('ignores a mic denial outside the phases that can request the mic', () => {
    const idle = createDrillState();
    expect(apply(idle, { type: 'MIC_DENIED' })).toBe(idle);

    const next = apply(reviewing(), { type: 'NEXT', nextRiffId: 'seg_9' });
    expect(apply(next, { type: 'MIC_DENIED' })).toBe(next);

    // A denial while the recorder is live is a failed take (`REARM`), never
    // this event, so a stale denial must not hijack the recording phase.
    const recordingState = recording();
    expect(apply(recordingState, { type: 'MIC_DENIED' })).toBe(recordingState);

    const error = apply(selected(), { type: 'MIC_DENIED' });
    expect(apply(error, { type: 'MIC_DENIED' })).toBe(error);
  });

  it('lets a new sentence or a cancel leave the mic error', () => {
    const denied = apply(selected(), { type: 'MIC_DENIED' });

    expect(
      apply(denied, { type: 'SELECT_RIFF', riffId: 'seg_2' }).phase,
    ).toBe('listening');
    expect(apply(denied, { type: 'CANCEL' })).toEqual(createDrillState());
  });

  it('ignores mic-granted outside the error phase', () => {
    const listening = selected();

    expect(apply(listening, { type: 'MIC_GRANTED' })).toBe(listening);
  });
});
