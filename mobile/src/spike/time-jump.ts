/**
 * Spike-only ad heuristic: a large forward jump in the video clock is more
 * likely an ad insertion than normal playback. P1 replaces this when the app
 * defines its own ad handling; it deliberately lives outside `platform/player`
 * so the P1 player seam does not inherit it.
 */
export function isTimeJump(
  previousMs: number,
  nextMs: number,
  toleranceMs = 1_500,
): boolean {
  return nextMs - previousMs > toleranceMs;
}
