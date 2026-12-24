/**
 * Practice modes (issues #25, #47, #261). A mode is how the learner uses the
 * panel, not which drill technique runs inside it: Luyện is the repeat-after
 * drill, Xem is continuous watching with the transcript, Nghe chép is sentence
 * dictation, Mẫu câu is a lesson made from the video's captions.
 *
 * Future techniques (shadowing) add a mode here plus a picker option and their
 * own playback branch; UI branches read the capability flags (`drill`,
 * `continuousPlayback`, `dictation`, `phrases`) instead of the mode string.
 */

import type { Segment } from './messages';

export const PRACTICE_MODES = [
  'watch',
  'practice',
  'dictation',
  'phrases',
] as const;

export type PracticeMode = (typeof PRACTICE_MODES)[number];

/** The mode a video without captions opens in: Mẫu câu has its prompt. */
export function captionlessMode(mode: PracticeMode): PracticeMode {
  return mode === 'phrases' ? 'phrases' : 'watch';
}

export type PracticeModeCapabilities = {
  label: string;
  /** Show the drill transport, recorder and manual A/B. */
  drill: boolean;
  /** The video plays continuously; Riff never owns the loop. */
  continuousPlayback: boolean;
  /** Show the sentence dictation card instead of the drill transcript UI. */
  dictation: boolean;
  /** Show the lesson instead of the transcript; entering stops the video. */
  phrases: boolean;
};

export const PRACTICE_MODE_CAPABILITIES: Record<
  PracticeMode,
  PracticeModeCapabilities
> = {
  practice: {
    label: 'Luyện',
    drill: true,
    continuousPlayback: false,
    dictation: false,
    phrases: false,
  },
  watch: {
    label: 'Xem',
    drill: false,
    continuousPlayback: true,
    dictation: false,
    phrases: false,
  },
  dictation: {
    label: 'Nghe chép',
    drill: false,
    continuousPlayback: false,
    dictation: true,
    phrases: false,
  },
  phrases: {
    label: 'Mẫu câu',
    drill: false,
    continuousPlayback: false,
    dictation: false,
    phrases: true,
  },
};

export function isPracticeMode(value: unknown): value is PracticeMode {
  return PRACTICE_MODES.some((mode) => mode === value);
}

/**
 * The segment under (or most recently passed by) the video clock. Keeping the
 * last segment through short caption gaps avoids a highlight that blinks off
 * between sentences; before the first segment there is nothing to show.
 */
export function playingSegmentId(
  segments: readonly Pick<Segment, 'id' | 'startMs' | 'endMs'>[] | null | undefined,
  timeMs: number,
): string | null {
  if (
    !segments ||
    segments.length === 0 ||
    !Number.isFinite(timeMs) ||
    timeMs < 0
  ) {
    return null;
  }

  let current: string | null = null;
  for (const segment of segments) {
    if (segment.startMs > timeMs) {
      break;
    }
    current = segment.id;
    if (timeMs < segment.endMs) {
      break;
    }
  }
  return current;
}

/**
 * The sentence a saved id means now. Ids are `seg_<startMs>`, so after a
 * re-segmentation (parser version) a stale id maps to the sentence starting
 * nearest to that time instead of losing the learner's place.
 */
export function resolveSegmentId(
  segments: readonly Pick<Segment, 'id' | 'startMs'>[],
  id: string | null,
): string | null {
  if (id === null) {
    return null;
  }
  if (segments.some((segment) => segment.id === id)) {
    return id;
  }
  const match = /^seg_(\d+)$/.exec(id);
  if (!match) {
    return null;
  }
  const startMs = Number(match[1]);
  let nearest: Pick<Segment, 'id' | 'startMs'> | null = null;
  for (const segment of segments) {
    if (
      nearest === null ||
      Math.abs(segment.startMs - startMs) < Math.abs(nearest.startMs - startMs)
    ) {
      nearest = segment;
    }
  }
  return nearest?.id ?? null;
}
