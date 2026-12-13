/**
 * Pure Xem (watch) logic: which sentence is active at a clock position,
 * where taps seek, when auto-scroll may run, and the ad-jump heuristic
 * (mobile spec §6.3/§8.2). No React, no storage — unit-tested directly.
 */
import type { Segment } from '@riff/lib/messages';

/**
 * Index of the segment active at `timeMs`: the last segment whose start is
 * at or before the clock (so gaps keep the previous sentence), or -1 before
 * the first segment / for an empty transcript.
 */
export function activeSegmentIndexAt(
  segments: readonly Segment[],
  timeMs: number,
): number {
  let active = -1;
  for (let index = 0; index < segments.length; index += 1) {
    if (segments[index].startMs <= timeMs) {
      active = index;
    } else {
      break;
    }
  }
  return active;
}

/** Tap-to-seek lands just inside the sentence (spec §6.3). */
export function seekTargetMs(segment: Segment): number {
  return segment.startMs + 50;
}

export type AutoScrollInput = {
  enabled: boolean;
  playing: boolean;
  nowMs: number;
  /** Auto-scroll stays paused until this timestamp after a transcript touch. */
  pausedUntilMs: number;
};

/** Auto-scroll runs only while playing, enabled, and outside the touch pause. */
export function shouldAutoScroll(input: AutoScrollInput): boolean {
  return input.enabled && input.playing && input.nowMs >= input.pausedUntilMs;
}

export type ClockSample = {
  timeMs: number;
  durationMs: number;
};

/**
 * Ad heuristic (§8.2): the IFrame API never announces ads, so a duration
 * change or a >1.5s clock jump between 100ms polls means "probably an ad
 * (or an external seek)". The first sample never flags.
 */
export function isAdJump(
  previous: ClockSample | null,
  current: ClockSample,
): boolean {
  if (previous === null) {
    return false;
  }
  if (current.durationMs !== previous.durationMs) {
    return true;
  }
  return Math.abs(current.timeMs - previous.timeMs) > 1_500;
}
