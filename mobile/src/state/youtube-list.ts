/**
 * A list of videos as InnerTube sends it, for a channel's grid and a
 * playlist (mobile spec §6.2): the rows, the token of the next page, and the
 * next page itself.
 */
import {
  findAll,
  imageUrl,
  isRecord,
  isVideoId,
  postInnerTube,
  textOf,
  type YoutubeRequestOptions,
} from '@/state/innertube';
import {
  videoFromRenderer,
  type YoutubeSearchItem,
} from '@/state/youtube-search';

export type VideoPage = {
  videos: YoutubeSearchItem[];
  /** Token of the next page, or null at the end. */
  continuation: string | null;
};

export type VideoListOptions = {
  /** A playlist's rows name their channel; a channel's rows do not. */
  rowChannel?: boolean;
};

/** An `ERROR` alert: YouTube will not show this list, so no retry. */
export function isRefusal(reply: unknown): boolean {
  return (
    isRecord(reply) &&
    findAll(reply.alerts, 'alertRenderer').some(
      (alert) => alert.type === 'ERROR',
    )
  );
}

/** The rows of a metadata block, flattened to their texts. */
export function metadataTexts(value: unknown): string[] {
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

const VIEWS = /\bviews?\b|watching/i;
const PUBLISHED = /\bago\b|^(streamed|premiered)/i;

function videoFromLockup(
  lockup: Record<string, unknown>,
  { rowChannel }: VideoListOptions,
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
  const first = rows[0] ?? '';
  const image = findAll(lockup.contentImage, 'image')[0];
  return {
    videoId: lockup.contentId,
    title,
    channel:
      rowChannel && !VIEWS.test(first) && !PUBLISHED.test(first) ? first : '',
    // The overlay badge that reads as a clock time.
    durationText: findAll(lockup.contentImage, 'thumbnailBadgeViewModel')
      .map((badge) => (typeof badge.text === 'string' ? badge.text : ''))
      .find((text) => /^\d+(:\d{2})+$/.test(text)),
    viewCountText: rows.find((text) => VIEWS.test(text)),
    publishedText: rows.find((text) => PUBLISHED.test(text)),
    thumbnailUrl: imageUrl(image?.sources),
  };
}

/**
 * The videos and next-page token among one list's direct children. Only its
 * own token counts: other tokens on a page are sort chips or other lists.
 */
export function readVideoItems(
  items: unknown[],
  options: VideoListOptions = {},
): VideoPage {
  const videos = new Map<string, YoutubeSearchItem>();
  let continuation: string | null = null;
  for (const item of items) {
    if (!isRecord(item)) continue;
    const next = item.continuationItemRenderer ?? item.continuationItemViewModel;
    if (isRecord(next)) {
      const token = findAll(next, 'continuationCommand')
        .map((command) => command.token)
        .find((value) => typeof value === 'string' && value !== '');
      if (typeof token === 'string') continuation = token;
      continue;
    }
    // A grid wraps each row; a playlist does not.
    const content = isRecord(item.richItemRenderer)
      ? item.richItemRenderer.content
      : item;
    if (!isRecord(content)) continue;
    const video = isRecord(content.lockupViewModel)
      ? videoFromLockup(content.lockupViewModel, options)
      : isRecord(content.videoRenderer)
        ? videoFromRenderer(content.videoRenderer)
        : null;
    if (video !== null) videos.set(video.videoId, video);
  }
  return { videos: [...videos.values()], continuation };
}

export async function fetchNextVideoPage(
  continuation: string,
  options: YoutubeRequestOptions,
  list: VideoListOptions = {},
): Promise<VideoPage> {
  const reply = await postInnerTube('browse', { continuation }, options);
  const appended = findAll(reply, 'appendContinuationItemsAction').flatMap(
    (action) =>
      Array.isArray(action.continuationItems) ? action.continuationItems : [],
  );
  if (appended.length === 0) throw new Error('unreadable list page');
  return readVideoItems(appended, list);
}
