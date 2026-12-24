/**
 * The stored video length is what tells an ad from the video (mobile spec
 * §8.2). A video trimmed since it was saved would read as an ad for ever, so
 * after `AD_WAIT_LIMIT_MS` of playing what looks like one, the stored length
 * is not believed on that player until the player proves another. Shared by
 * Xem and the practice pass.
 */
import type { PlayerAdapter } from '@/platform/player';
import { isForeignDuration } from '@/state/watch';

/** The longest wait on what looks like an ad. */
export const AD_WAIT_LIMIT_MS = 90_000;
/** A longer gap between two looks is not time spent watching an ad. */
const MAX_AD_STEP_MS = 1_000;

/** Per player: 0 = the stored length is doubted, else the proven one. */
const replaced = new WeakMap<PlayerAdapter, number>();
/** Per player: the length handed back to be saved last. */
const saved = new WeakMap<PlayerAdapter, number>();
/** Per player: how long the ad on it has played; `at` while it is playing. */
const adPlayed = new WeakMap<
  PlayerAdapter,
  { ms: number; at: number | null }
>();

/** The length to judge an ad by; 0 = none. */
export function trustedDurationMs(
  adapter: PlayerAdapter,
  storedMs: number,
): number {
  return replaced.get(adapter) ?? storedMs;
}

export function doubtDuration(adapter: PlayerAdapter): void {
  replaced.set(adapter, 0);
}

/**
 * One look at the player by either mode. Adds up the time it was seen playing
 * something that is not the trusted length, a paused one not counting, and
 * starts over once that is gone. True past the limit.
 */
export function countAdPlaying(
  adapter: PlayerAdapter,
  onAd: boolean,
  playing: boolean,
): boolean {
  if (!onAd) {
    adPlayed.delete(adapter);
    return false;
  }
  const now = performance.now();
  const count = adPlayed.get(adapter) ?? { ms: 0, at: null };
  if (playing && count.at !== null) {
    count.ms += Math.min(now - count.at, MAX_AD_STEP_MS);
  }
  count.at = playing ? now : null;
  adPlayed.set(adapter, count);
  return count.ms > AD_WAIT_LIMIT_MS;
}

/**
 * The start of a sentence played in a video of this length. Returns it when
 * it is to be saved: it replaces a doubted stored length, or a length saved
 * wrongly before.
 */
export function proveDuration(
  adapter: PlayerAdapter,
  reportedMs: number,
  storedMs: number,
): number | null {
  if (replaced.get(adapter) !== 0) return null;
  const kept = saved.get(adapter) ?? storedMs;
  if (isForeignDuration(storedMs, reportedMs)) {
    replaced.set(adapter, reportedMs);
  } else {
    replaced.delete(adapter);
  }
  if (!isForeignDuration(kept, reportedMs)) return null;
  saved.set(adapter, reportedMs);
  return reportedMs;
}
