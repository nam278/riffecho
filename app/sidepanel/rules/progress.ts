/**
 * Progress and attempt math. Pure; no React, zustand or Chrome imports.
 */

import type { Segment } from '@/lib/messages';
import { nearestPlaybackRate, type PlaybackRate } from '@/lib/playback-rate';
import type { Progress, RiffState } from '@/lib/storage';

export function createDefaultProgress(now: number = Date.now()): Progress {
  return {
    activeSegmentId: null,
    loopMarks: [],
    riffState: {},
    lastOpenedAt: now,
  };
}

export function countPracticed(progress: Progress, segments: Segment[] | null): number {
  if (!segments) {
    return 0;
  }
  return segments.reduce(
    (total, segment) =>
      total + ((progress.riffState[segment.id]?.attempts ?? 0) > 0 ? 1 : 0),
    0,
  );
}

/** The Luyện speed: the nearest step; null for non-finite input. */
export function clampRate(rate: number): PlaybackRate | null {
  return Number.isFinite(rate) ? nearestPlaybackRate(rate) : null;
}

/**
 * Progress accounting for one saved take (v1.33). Every take, including a
 * Thử lại that replaces the previous one, is one attempt. The legacy
 * `good`/`again` status and `goodCount` are kept as-is; the one-sentence card
 * never writes or clears them.
 *
 * v1.2 stores one pass per attempt. The legacy `RiffState.repeats` field stays
 * in the storage schema so older progress records keep loading.
 */
export function nextAttemptState(
  previous: RiffState | undefined,
  now: number,
): RiffState {
  return {
    status: previous?.status ?? 'new',
    repeats: 1,
    attempts: (previous?.attempts ?? 0) + 1,
    goodCount: previous?.goodCount ?? 0,
    lastAt: now,
  };
}
