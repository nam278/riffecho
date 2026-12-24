/**
 * YouTube search for Home (#209, owner-directed deviation from spec §6.2's
 * "no feed/no suggestions"): POST the InnerTube `search` endpoint and walk the
 * reply for `videoRenderer` and `channelRenderer` rows only — shorts and
 * playlists never become cards. Results are session memory only: nothing here
 * reads or writes storage; what is sent is the query text, only when the
 * learner searches (disclosed in mobile-spec/README).
 *
 * Tapping a video reuses the paste-link flow (`prepareUrlOpen`), so a
 * video without English captions fails there exactly like a pasted link.
 */
import {
  findAll,
  imageUrl,
  isChannelId,
  isRecord,
  isVideoId,
  postInnerTube,
  textOf,
  type YoutubeRequestOptions,
} from '@/state/innertube';

export type YoutubeSearchItem = {
  videoId: string;
  title: string;
  /** '' in a channel view, where every row is the same channel. */
  channel: string;
  durationText?: string;
  viewCountText?: string;
  publishedText?: string;
  thumbnailUrl: string;
};

export type YoutubeChannel = {
  channelId: string;
  name: string;
  /** `@name`, or ''. */
  handle: string;
  subscribersText: string;
  avatarUrl: string;
};

export type YoutubeSearchResults = {
  videos: YoutubeSearchItem[];
  channels: YoutubeChannel[];
};

const MAX_RESULTS = 20;
/** InnerTube search filter: channels only. */
const CHANNELS_ONLY = 'EgIQAg==';

/** A `videoRenderer`, or null when it cannot make a card. */
export function videoFromRenderer(
  renderer: Record<string, unknown>,
): YoutubeSearchItem | null {
  if (!isVideoId(renderer.videoId)) return null;
  const title = textOf(renderer.title);
  if (title === '') return null;
  const thumbnail = isRecord(renderer.thumbnail)
    ? renderer.thumbnail.thumbnails
    : undefined;
  return {
    videoId: renderer.videoId,
    title,
    channel: textOf(renderer.ownerText),
    durationText: textOf(renderer.lengthText) || undefined,
    viewCountText: textOf(renderer.viewCountText) || undefined,
    thumbnailUrl: imageUrl(thumbnail),
  };
}

function channelFromRenderer(
  renderer: Record<string, unknown>,
): YoutubeChannel | null {
  if (!isChannelId(renderer.channelId)) return null;
  const name = textOf(renderer.title);
  if (name === '') return null;
  // YouTube puts the handle in `subscriberCountText` and the subscribers in
  // `videoCountText`: go by what the text says, not by the field's name.
  const texts = [
    textOf(renderer.subscriberCountText),
    textOf(renderer.videoCountText),
  ];
  const thumbnail = isRecord(renderer.thumbnail)
    ? renderer.thumbnail.thumbnails
    : undefined;
  return {
    channelId: renderer.channelId,
    name,
    handle: texts.find((text) => text.startsWith('@')) ?? '',
    subscribersText: texts.find((text) => /subscriber/i.test(text)) ?? '',
    avatarUrl: imageUrl(thumbnail),
  };
}

/** The first `MAX_RESULTS` usable rows under `key`, one per id. */
function collect<T>(
  value: unknown,
  key: string,
  toItem: (renderer: Record<string, unknown>) => T | null,
  idOf: (item: T) => string,
): T[] {
  const items = new Map<string, T>();
  for (const renderer of findAll(value, key)) {
    const item = toItem(renderer);
    if (item !== null && !items.has(idOf(item))) items.set(idOf(item), item);
    if (items.size >= MAX_RESULTS) break;
  }
  return [...items.values()];
}

/** Pure walk over an unknown InnerTube reply; tolerant of any shape. */
export function parseYoutubeSearchResponse(
  value: unknown,
): YoutubeSearchResults {
  return {
    videos: collect(
      value,
      'videoRenderer',
      videoFromRenderer,
      (item) => item.videoId,
    ),
    channels: collect(
      value,
      'channelRenderer',
      channelFromRenderer,
      (item) => item.channelId,
    ),
  };
}

export async function searchYouTube(
  query: string,
  options: YoutubeRequestOptions = {},
): Promise<YoutubeSearchResults> {
  const trimmed = query.trim();
  if (trimmed === '') return { videos: [], channels: [] };
  return parseYoutubeSearchResponse(
    await postInnerTube('search', { query: trimmed }, options),
  );
}

export async function searchYouTubeChannels(
  query: string,
  options: YoutubeRequestOptions = {},
): Promise<YoutubeChannel[]> {
  const trimmed = query.trim();
  if (trimmed === '') return [];
  return parseYoutubeSearchResponse(
    await postInnerTube(
      'search',
      { query: trimmed, params: CHANNELS_ONLY },
      options,
    ),
  ).channels;
}
