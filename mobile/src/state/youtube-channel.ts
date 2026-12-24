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
  isVideoId,
  postInnerTube,
  textOf,
  type YoutubeRequestOptions,
} from '@/state/innertube';
import {
  videoFromRenderer,
  type YoutubeChannel,
  type YoutubeSearchItem,
} from '@/state/youtube-search';

export type ChannelPage = {
  /** Null when the reply names no channel (a next page). */
  channel: YoutubeChannel | null;
  videos: YoutubeSearchItem[];
  /** Token of the next page, or null at the end. */
  continuation: string | null;
};

export class ChannelNotFoundError extends Error {
  constructor() {
    super('YouTube channel not found');
  }
}

/** The channel's "Videos" tab, newest first. */
const VIDEOS_TAB = 'EgZ2aWRlb3PyBgQKAjoA';

/** The rows of a metadata block, flattened to their texts. */
function metadataTexts(value: unknown): string[] {
  return findAll(value, 'contentMetadataViewModel')
    .flatMap((model) =>
      Array.isArray(model.metadataRows) ? model.metadataRows : [],
    )
    .flatMap((row: unknown) =>
      isRecord(row) && Array.isArray(row.metadataParts)
        ? row.metadataParts
        : [],
    )
    .map((part: unknown) => (isRecord(part) ? textOf(part.text) : ''));
}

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

function videoFromLockup(
  lockup: Record<string, unknown>,
): YoutubeSearchItem | null {
  if (
    lockup.contentType !== undefined &&
    lockup.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO'
  ) {
    return null;
  }
  if (!isVideoId(lockup.contentId)) return null;
  const meta = findAll(lockup.metadata, 'lockupMetadataViewModel')[0];
  const title = textOf(meta?.title);
  if (title === '') return null;
  const rows = metadataTexts(meta);
  const image = findAll(lockup.contentImage, 'image')[0];
  return {
    videoId: lockup.contentId,
    title,
    channel: '',
    // The overlay badge that reads as a clock time.
    durationText: findAll(lockup.contentImage, 'thumbnailBadgeViewModel')
      .map((badge) => (typeof badge.text === 'string' ? badge.text : ''))
      .find((text) => /^\d+(:\d{2})+$/.test(text)),
    viewCountText: rows.find((text) => /\bviews?\b|watching/i.test(text)),
    publishedText: rows.find((text) =>
      /\bago\b|^(streamed|premiered)/i.test(text),
    ),
    thumbnailUrl: imageUrl(image?.sources),
  };
}

/** The videos and next-page token of one grid's direct children. */
function readGrid(items: unknown[]): Omit<ChannelPage, 'channel'> {
  const videos = new Map<string, YoutubeSearchItem>();
  let continuation: string | null = null;
  for (const item of items) {
    if (!isRecord(item)) continue;
    // Only the grid's own token: other tokens on the page are sort chips.
    if (isRecord(item.continuationItemRenderer)) {
      const token = findAll(
        item.continuationItemRenderer,
        'continuationCommand',
      )[0]?.token;
      if (typeof token === 'string' && token !== '') continuation = token;
      continue;
    }
    const content = isRecord(item.richItemRenderer)
      ? item.richItemRenderer.content
      : undefined;
    if (!isRecord(content)) continue;
    const video = isRecord(content.lockupViewModel)
      ? videoFromLockup(content.lockupViewModel)
      : isRecord(content.videoRenderer)
        ? videoFromRenderer(content.videoRenderer)
        : null;
    if (video !== null) videos.set(video.videoId, video);
  }
  return { videos: [...videos.values()], continuation };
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
    const refused =
      isRecord(reply) &&
      findAll(reply.alerts, 'alertRenderer').some(
        (alert) => alert.type === 'ERROR',
      );
    if (refused) throw new ChannelNotFoundError();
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
    ...readGrid(Array.isArray(grid?.contents) ? grid.contents : []),
  };
}

export async function fetchMoreChannelVideos(
  continuation: string,
  options: YoutubeRequestOptions = {},
): Promise<ChannelPage> {
  const reply = await postInnerTube('browse', { continuation }, options);
  const appended = findAll(reply, 'appendContinuationItemsAction').flatMap(
    (action) =>
      Array.isArray(action.continuationItems) ? action.continuationItems : [],
  );
  if (appended.length === 0) throw new Error('unreadable channel page');
  return { channel: null, ...readGrid(appended) };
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
