/**
 * Pure Xem (watch) logic: which sentence is active at a clock position,
 * where taps seek, when auto-scroll may run, and the ad-jump heuristic
 * (mobile spec §6.3/§8.2). No React, no storage — unit-tested directly.
 */
import type { Segment } from '@riff/lib/messages';

/**
 * Index of the segment active at `timeMs`: the segment containing the clock
 * (`startMs <= timeMs < endMs`), or the last sentence started while between
 * sentences — a gap never blanks the highlight or the Xem subtitle (matches
 * the extension's `playingSegmentId`). -1 before the first segment, after the
 * last one ends, or for an empty transcript (spec §6.3).
 */
export function activeSegmentIndexAt(
  segments: readonly Segment[],
  timeMs: number,
): number {
  let started = -1;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (timeMs < segment.startMs) {
      break;
    }
    if (timeMs < segment.endMs) {
      return index;
    }
    started = index;
  }
  // Hold the last started sentence through a gap to the next one; after the
  // final sentence ends, nothing is active.
  return started >= 0 && started < segments.length - 1 ? started : -1;
}

/**
 * The sentence just spoken: the last one that had started by `timeMs`, lit or
 * not. -1 before the first.
 */
export function spokenSegmentIndexAt(
  segments: readonly Segment[],
  timeMs: number,
): number {
  let spoken = -1;
  while (
    spoken + 1 < segments.length &&
    segments[spoken + 1]!.startMs <= timeMs
  ) {
    spoken += 1;
  }
  return spoken;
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

/** How long the list stays put after the learner's last scroll. */
export const AUTO_SCROLL_PAUSE_MS = 8_000;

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
  if (previous === null || current.durationMs <= 0) {
    return false;
  }
  if (
    previous.durationMs > 0 &&
    current.durationMs !== previous.durationMs
  ) {
    return true;
  }
  return Math.abs(current.timeMs - previous.timeMs) > 1_500;
}

/** A reported duration this far from the stored one is not this video's. */
const STORED_DURATION_DELTA_MS = 2_000;

/**
 * Whether the player is showing something other than the video (an ad): it
 * reports a duration that is not the stored one. False while either is
 * unknown (§8.2).
 */
export function isForeignDuration(
  storedMs: number,
  reportedMs: number,
): boolean {
  if (storedMs <= 0 || reportedMs <= 0) return false;
  return Math.abs(reportedMs - storedMs) > STORED_DURATION_DELTA_MS;
}

export type PlayerErrorNotice = { text: string; retry: boolean };

/** What an IFrame player error code means to the learner. */
export function playerErrorNotice(code: number): PlayerErrorNotice {
  if (code === 101 || code === 150) {
    return { text: 'Chủ video không cho phát ngoài YouTube.', retry: false };
  }
  if (code === 100) {
    return { text: 'Video đã bị gỡ hoặc để riêng tư.', retry: false };
  }
  return { text: 'Không phát được video này.', retry: true };
}

export type PlayerStatus =
  | 'loading'
  | 'ready'
  | 'not-found'
  | 'load-failed'
  | 'mount-failed';

export type WatchMainView =
  | 'loading'
  | 'not-found'
  | 'load-failed'
  | 'mount-failed'
  | 'empty-transcript'
  | 'dictation'
  | 'transcript';

/** Which main region the Player renders below the video (error branches). */
export function watchMainView(input: {
  playerStatus: PlayerStatus;
  watching: boolean;
  segmentCount: number;
  /** The video is read, so no sentences means it has none. */
  captionsRead?: boolean;
}): WatchMainView {
  switch (input.playerStatus) {
    case 'not-found':
      return 'not-found';
    case 'load-failed':
      return 'load-failed';
    case 'mount-failed':
      return 'mount-failed';
    case 'loading':
      // The captions are known before the player is: show the sentences.
      if (input.segmentCount === 0 && input.captionsRead !== true) {
        return 'loading';
      }
      if (!input.watching) return 'dictation';
      return input.segmentCount === 0 ? 'empty-transcript' : 'transcript';
    case 'ready':
      if (!input.watching) return 'dictation';
      return input.segmentCount === 0 ? 'empty-transcript' : 'transcript';
  }
}

/**
 * Video width: full screen width (owner 2027-01-02), with `aspect-video`
 * driving the 16:9 height. On a short landscape viewport the 16:9 height
 * is capped at 45dvh so the header/content below stay reachable; tall
 * portrait screens always get the full width. There is no collapsed
 * thumb state — focus mode hides chrome only and keeps the video
 * expanded (owner 2026-12-13).
 */
export function videoWidthCss(): string {
  return 'min(100%, calc(45dvh * 16 / 9))';
}

/**
 * App-owned fullscreen stage (owner request 2026-12-15): fit a 16:9 frame
 * inside the viewport, width-limited in portrait and height-limited in
 * landscape. The stage centers it; the subtitle overlay stays anchored to
 * the frame bottom and YouTube's native fullscreen is disabled (`fs: 0`).
 */
export function fullscreenVideoWidthCss(): string {
  return 'min(100vw, calc(100dvh * 16 / 9))';
}

/** A place this close to the end starts a video over: 5 s, or 2 %. */
const END_TAIL_MS = 5_000;
const END_TAIL_SHARE = 0.02;

export function nearEnd(positionMs: number, durationMs: number): boolean {
  const tail = Math.max(END_TAIL_MS, durationMs * END_TAIL_SHARE);
  return durationMs > 0 && positionMs >= durationMs - tail;
}

/** Silence and end cards after the last sentence still count as its end. */
const OUTRO_MS = 60_000;

/**
 * Whether Xem starts over instead of resuming at this sentence: it begins at
 * or near the end, or it is the last one and only an outro follows it.
 * Resuming there would end the video, and move on, within seconds.
 */
export function startsOver(
  segments: readonly Pick<Segment, 'startMs' | 'endMs'>[],
  index: number,
  durationMs: number,
): boolean {
  const segment = segments[index];
  if (segment === undefined) return false;
  if (nearEnd(segment.startMs, durationMs)) return true;
  return (
    index === segments.length - 1 &&
    durationMs > 0 &&
    (nearEnd(segment.endMs, durationMs) ||
      durationMs - segment.endMs <= OUTRO_MS)
  );
}

/**
 * Where a first dictation session starts (spec §6.3 "Học câu này"): the
 * sentence the learner was watching when they switched modes, falling back
 * to the stored resume segment. A stale watch id (other video) is ignored.
 */
export function dictationPreferredSegmentId(input: {
  segments: readonly Segment[];
  watchSegmentId: string | null;
  resumeSegmentId: string | null;
}): string | null {
  if (
    input.watchSegmentId !== null &&
    input.segments.some((segment) => segment.id === input.watchSegmentId)
  ) {
    return input.watchSegmentId;
  }
  return input.resumeSegmentId;
}
