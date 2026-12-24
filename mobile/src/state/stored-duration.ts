/**
 * The stored video length is what tells an ad from the video (mobile spec
 * §8.2). A video trimmed since it was saved would read as an ad for ever, so
 * after one capped wait the stored length is not believed on that player,
 * until the player proves another. Shared by Xem and the practice pass.
 */
import type { PlayerAdapter } from '@/platform/player';
import { isForeignDuration } from '@/state/watch';

/** The longest wait on what looks like an ad. */
export const AD_WAIT_LIMIT_MS = 90_000;

/** Per player: 0 = the stored length is doubted, else the proven one. */
const replaced = new WeakMap<PlayerAdapter, number>();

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
 * The start of a sentence played in a video of this length. Returns it when
 * it replaces a doubted stored length, so it can be saved.
 */
export function proveDuration(
  adapter: PlayerAdapter,
  reportedMs: number,
  storedMs: number,
): number | null {
  if (replaced.get(adapter) !== 0) return null;
  if (!isForeignDuration(storedMs, reportedMs)) {
    replaced.delete(adapter);
    return null;
  }
  replaced.set(adapter, reportedMs);
  return reportedMs;
}
