/**
 * YouTube search for Home (#209, owner-directed deviation from spec §6.2's
 * "no feed/no suggestions"): POST the InnerTube `search` endpoint and walk the
 * reply for `videoRenderer` and `channelRenderer` rows, or for the playlist
 * lockups of a playlists-only search — shorts never become cards. Results are
 * session memory only: nothing here
 * reads or writes storage; what is sent is the query text, only when the
 * learner searches (disclosed in mobile-spec/README).
 *
 * Tapping a video reuses the paste-link flow (`prepareUrlOpen`), so a video
 * without English captions opens in Xem there exactly like a pasted link.
 */
import {
  findAll,
  imageUrl,
  isChannelId,
  isPlaylistId,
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
  /** The id the row's channel name links to, when it does. */
  channelId?: string;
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

export type YoutubePlaylist = {
  playlistId: string;
  /** '' until a reply names it (a pasted link). */
  title: string;
  channel: string;
  /** As sent: `33 videos`, `107 episodes`, `51 lessons`; or ''. */
  videoCountText: string;
  thumbnailUrl: string;
};

export type YoutubeSearchResults = {
  videos: YoutubeSearchItem[];
  channels: YoutubeChannel[];
};

const MAX_RESULTS = 20;
/** InnerTube search filters: channels only, playlists only. */
const CHANNELS_ONLY = 'EgIQAg==';
const PLAYLISTS_ONLY = 'EgIQAw==';
/** Podcasts and courses are playlists too. */
const PLAYLIST_TYPES = new Set([
  'LOCKUP_CONTENT_TYPE_PLAYLIST',
  'LOCKUP_CONTENT_TYPE_PODCAST',
  'LOCKUP_CONTENT_TYPE_COURSE',
]);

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
  const channelId = findAll(renderer.ownerText, 'browseEndpoint')[0]?.browseId;
  return {
    videoId: renderer.videoId,
    title,
    channel: textOf(renderer.ownerText),
    ...(isChannelId(channelId) ? { channelId } : {}),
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

export function isVideoCount(text: string): boolean {
  return /^[\d.,]+[KM]? (videos?|episodes?|lessons?)$/.test(text);
}

function playlistFromLockup(
  lockup: Record<string, unknown>,
): YoutubePlaylist | null {
  if (!PLAYLIST_TYPES.has(String(lockup.contentType))) return null;
  if (!isPlaylistId(lockup.contentId)) return null;
  const meta = findAll(lockup.metadata, 'lockupMetadataViewModel')[0];
  const title = textOf(meta?.title);
  if (title === '') return null;
  // The first line names the channel, then the kind of list.
  const by = textOf(
    findAll(meta?.metadata, 'contentMetadataViewModel')
      .flatMap((model) => findAll(model.metadataRows, 'text'))
      .at(0),
  );
  const image = findAll(lockup.contentImage, 'image')[0];
  return {
    playlistId: lockup.contentId,
    title,
    channel: /^(Playlist|Podcast|Course)$/.test(by) ? '' : by,
    videoCountText:
      findAll(lockup.contentImage, 'thumbnailBadgeViewModel')
        .map((badge) => (typeof badge.text === 'string' ? badge.text : ''))
        .find(isVideoCount) ?? '',
    thumbnailUrl: imageUrl(image?.sources),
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

export async function searchYouTubePlaylists(
  query: string,
  options: YoutubeRequestOptions = {},
): Promise<YoutubePlaylist[]> {
  const trimmed = query.trim();
  if (trimmed === '') return [];
  return collect(
    await postInnerTube(
      'search',
      { query: trimmed, params: PLAYLISTS_ONLY },
      options,
    ),
    'lockupViewModel',
    playlistFromLockup,
    (item) => item.playlistId,
  );
}
