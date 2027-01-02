/**
 * Pure target-video selection for external subtitles (issue #282).
 *
 * Each frame picks the best `<video>` it can see: hidden, transparent,
 * off-screen and very small videos are ignored, a playing video beats a paused
 * one, and the largest remaining area wins (ties keep document order).
 */

export const EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH = 120;
export const EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT = 68;

export type ExternalSubtitleVideoCandidate<T> = {
  video: T;
  width: number;
  height: number;
  /** `getComputedStyle(video).display`. */
  display: string;
  /** `getComputedStyle(video).visibility`. */
  visibility: string;
  /** `getComputedStyle(video).opacity` as a number. */
  opacity: number;
  /** The video rect intersects the frame viewport. */
  intersectsViewport: boolean;
  playing: boolean;
};

function isUsable(candidate: ExternalSubtitleVideoCandidate<unknown>): boolean {
  return (
    candidate.width >= EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH &&
    candidate.height >= EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT &&
    candidate.display !== 'none' &&
    candidate.visibility !== 'hidden' &&
    candidate.visibility !== 'collapse' &&
    candidate.opacity > 0 &&
    candidate.intersectsViewport
  );
}

function pickLargest<T>(
  candidates: readonly ExternalSubtitleVideoCandidate<T>[],
): T | null {
  let best: ExternalSubtitleVideoCandidate<T> | null = null;
  let bestArea = 0;
  for (const candidate of candidates) {
    const area = candidate.width * candidate.height;
    if (best === null || area > bestArea) {
      best = candidate;
      bestArea = area;
    }
  }
  return best === null ? null : best.video;
}

export function pickExternalSubtitleVideo<T>(
  candidates: readonly ExternalSubtitleVideoCandidate<T>[],
): T | null {
  const usable = candidates.filter(isUsable);
  if (usable.length === 0) {
    return null;
  }
  const playing = usable.filter((candidate) => candidate.playing);
  return pickLargest(playing.length > 0 ? playing : usable);
}
