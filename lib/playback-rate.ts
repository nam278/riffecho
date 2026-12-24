/**
 * The listening speeds Luyện and Nghe chép offer, in both apps (owner
 * 2026-12-24). Each mode keeps its own choice among them.
 */
export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

export function isPlaybackRate(value: unknown): value is PlaybackRate {
  return PLAYBACK_RATES.some((rate) => rate === value);
}

/** A speed between two steps takes the nearer; halfway takes the slower. */
export function nearestPlaybackRate(rate: number): PlaybackRate {
  return PLAYBACK_RATES.reduce<PlaybackRate>(
    (best, step) =>
      Math.abs(step - rate) < Math.abs(best - rate) ? step : best,
    PLAYBACK_RATES[0],
  );
}
