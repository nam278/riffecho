/**
 * The channel view on Home (mobile spec §6.2): a channel's newest videos,
 * their next page, and a pasted `@handle` resolved to its channel id. Each
 * request is sent only on the learner's tap; replies are session memory only.
 */
import {
  findAll,
  imageUrl,
  InnerTubeHttpError,
  isChannelId,
  isRecord,
  postInnerTube,
  type YoutubeRequestOptions,
} from '@/state/innertube';
import {
  fetchNextVideoPage,
  isRefusal,
  metadataTexts,
  readVideoItems,
  type VideoPage,
} from '@/state/youtube-list';
import type { YoutubeChannel } from '@/state/youtube-search';

export type ChannelPage = VideoPage & {
  /** Null when the reply names no channel (a next page). */
  channel: YoutubeChannel | null;
};

export class ChannelNotFoundError extends Error {
  constructor() {
    super('YouTube channel not found');
  }
}

/** The channel's "Videos" tab, newest first. */
const VIDEOS_TAB = 'EgZ2aWRlb3PyBgQKAjoA';

function channelOf(reply: unknown): YoutubeChannel | null {
  const meta = findAll(reply, 'channelMetadataRenderer')[0];
  if (meta === undefined || !isChannelId(meta.externalId)) return null;
  const header = metadataTexts(findAll(reply, 'pageHeaderViewModel'));
  const vanity =
    typeof meta.vanityChannelUrl === 'string'
      ? /\/(@[^/?#]+)$/.exec(meta.vanityChannelUrl)?.[1]
      : undefined;
  return {
    channelId: meta.externalId,
    name: typeof meta.title === 'string' ? meta.title : '',
    handle: header.find((text) => text.startsWith('@')) ?? vanity ?? '',
    subscribersText: header.find((text) => /subscriber/i.test(text)) ?? '',
    avatarUrl: imageUrl(
      isRecord(meta.avatar) ? meta.avatar.thumbnails : undefined,
    ),
  };
}

export async function fetchChannelVideos(
  channelId: string,
  options: YoutubeRequestOptions = {},
): Promise<ChannelPage> {
  if (!isChannelId(channelId)) throw new ChannelNotFoundError();
  const reply = await postInnerTube(
    'browse',
    { browseId: channelId, params: VIDEOS_TAB },
    options,
  );
  if (!isRecord(reply) || !isRecord(reply.contents)) {
    if (isRefusal(reply)) throw new ChannelNotFoundError();
    throw new Error('unreadable channel reply');
  }
  const grid = findAll(reply.contents, 'richGridRenderer')[0];
  const channel = channelOf(reply);
  // Neither a grid nor a channel: not an empty channel, a reply to retry.
  if (grid === undefined && channel === null) {
    throw new Error('unreadable channel reply');
  }
  return {
    channel,
    ...readVideoItems(Array.isArray(grid?.contents) ? grid.contents : []),
  };
}

export async function fetchMoreChannelVideos(
  continuation: string,
  options: YoutubeRequestOptions = {},
): Promise<ChannelPage> {
  return {
    channel: null,
    ...(await fetchNextVideoPage(continuation, options)),
  };
}

/** `@handle` → channel id, through YouTube's own URL resolver. */
export async function resolveChannelHandle(
  handle: string,
  options: YoutubeRequestOptions = {},
): Promise<string> {
  let reply: unknown;
  try {
    reply = await postInnerTube(
      'navigation/resolve_url',
      { url: `https://www.youtube.com/${handle}` },
      options,
    );
  } catch (error) {
    if (error instanceof InnerTubeHttpError && error.status === 404) {
      throw new ChannelNotFoundError();
    }
    throw error;
  }
  const id = findAll(reply, 'browseEndpoint')[0]?.browseId;
  if (!isChannelId(id)) throw new ChannelNotFoundError();
  return id;
}
