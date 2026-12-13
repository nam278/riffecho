/**
 * Pure policy for drill playback, riff transitions and take playback.
 *
 * Kept out of the React hook so the single-speaker and no-auto-play rules can
 * be tested without a DOM/media harness. v1.33 removed A/B/A: the learner's
 * take is the only drill-owned playback besides the video sample.
 */

import type { DrillPhase } from '../../lib/drill';
import type { LoopPhase } from '../../lib/loop';
import type { TakePlaybackStage } from '../../lib/recorder';

/**
 * Hiding the side panel must silence everything the drill owns. The sample
 * loop reports through `view.loopPhase`; take playback lives inside
 * `useDrillPlayback`. Xem keeps its continuous video because the panel has no
 * drill capability there.
 */
export function hideStopAction(input: {
  drill: boolean;
  takeRunning: boolean;
  loopPhase: LoopPhase;
}): 'stop' | 'ignore' {
  if (!input.drill) {
    return 'ignore';
  }
  return input.takeRunning ||
    input.loopPhase === 'playing' ||
    input.loopPhase === 'gap'
    ? 'stop'
    : 'ignore';
}

/**
 * The take button owns the speaker while it runs; pressing it again is ignored
 * rather than restarting the take under the learner. The sample is stopped by
 * the caller before a take starts.
 */
export function playbackDecision(
  owner: TakePlaybackStage,
): 'start' | 'ignore' {
  return owner === 'idle' ? 'start' : 'ignore';
}

/**
 * `Nghe mẫu` must select the active range before playing when the drill has
 * no riff yet (idle/next). Every other phase still has its riff selected, so
 * the sample can play without resetting the machine or dropping the take.
 */
export function sampleStartAction(phase: DrillPhase): 'select' | 'play' {
  switch (phase) {
    case 'idle':
    case 'next':
      return 'select';
    case 'listening':
    case 'recording':
    case 'reviewing':
    case 'error':
      return 'play';
  }
}

/**
 * Entering Luyện must silence continuous playback exactly once per
 * activation, tab and video. The mode switch already sends STOP, but
 * opening the panel with Luyện saved (or an SPA video change while in
 * Luyện) has no switch — without this the new video plays straight
 * through behind the drill card. `tabId` must be resolved first, or
 * the STOP would be dropped before it can be sent. The caller keeps
 * the stopped key as `${tabId}:${videoId}`: a transient unresolved
 * tab keeps its key (no refire), while leaving `/watch` (videoId
 * null) clears it so returning to the same video stops again.
 */
export function drillEntryStopAction(input: {
  drill: boolean;
  videoId: string | null;
  tabId: number | null;
  stoppedForKey: string | null;
}): 'stop' | 'ignore' {
  if (!input.drill || input.videoId === null || input.tabId === null) {
    return 'ignore';
  }
  return input.stoppedForKey === `${input.tabId}:${input.videoId}`
    ? 'ignore'
    : 'stop';
}

export type RiffTransition = 'select' | 'next';

/**
 * Clicking a sentence is an explicit "hear this" gesture. Câu trước/Câu sau/
 * Bỏ qua only choose the riff; the learner starts the sample with Nghe mẫu.
 */
export function transitionPlayback(
  transition: RiffTransition,
): 'play' | 'focus' {
  return transition === 'select' ? 'play' : 'focus';
}
