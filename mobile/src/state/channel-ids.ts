/**
 * Which channel a video is from, as YouTube's own replies told it this app
 * session (a search row, or the player reply captions are read from). Never
 * guessed from a name, never stored.
 */
import { isChannelId } from '@/state/innertube';

const known = new Map<string, string>();

export function rememberChannel(
  videoId: string,
  channelId: string | null | undefined,
): void {
  if (isChannelId(channelId)) known.set(videoId, channelId);
}

export function knownChannel(videoId: string): string | null {
  return known.get(videoId) ?? null;
}

export function forgetChannels(): void {
  known.clear();
}
