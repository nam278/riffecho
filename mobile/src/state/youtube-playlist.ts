/**
 * The playlist view on Home (mobile spec §6.2): a playlist's videos and its
 * next pages. Only the playlist id is sent, on the learner's tap; replies are
 * session memory only. A list may hold fewer videos than YouTube counts
 * (hidden or removed ones): that is not an error.
 */
import {
  findAll,
  imageUrl,
  isPlaylistId,
  isRecord,
  postInnerTube,
  textOf,
  type YoutubeRequestOptions,
} from '@/state/innertube';
import {
  fetchNextVideoPage,
  isRefusal,
  metadataTexts,
  readVideoItems,
  type VideoPage,
} from '@/state/youtube-list';
import {
  isVideoCount,
  type YoutubePlaylist,
} from '@/state/youtube-search';

export type PlaylistPage = VideoPage & {
  /** Null on a next page. */
  playlist: YoutubePlaylist | null;
};

/** Private, removed, or a kind of list that is never asked for. */
export class PlaylistUnavailableError extends Error {
  constructor() {
    super('YouTube playlist unavailable');
  }
}

/** What the header says about the list; '' for what it does not. */
function playlistOf(reply: unknown, playlistId: string): YoutubePlaylist {
  const meta = findAll(reply, 'playlistMetadataRenderer')[0];
  const header = findAll(reply, 'pageHeaderViewModel')[0];
  const owner = textOf(findAll(header, 'avatarStackViewModel')[0]?.text);
  const hero = findAll(header?.heroImage, 'image')[0];
  return {
    playlistId,
    title: typeof meta?.title === 'string' ? meta.title : '',
    channel: owner.replace(/^by /, ''),
    videoCountText: metadataTexts(header).find(isVideoCount) ?? '',
    thumbnailUrl: imageUrl(hero?.sources),
  };
}

/** The rows of the list itself, not of anything listed under it. */
function listItems(contents: unknown): unknown[] {
  return findAll(contents, 'itemSectionRenderer').flatMap((section) =>
    Array.isArray(section.contents) ? section.contents : [],
  );
}

/** Rows that are neither the next-page one nor YouTube saying it is empty. */
function hasUnknownRows(items: unknown[]): boolean {
  const rows = items.filter(
    (item) =>
      isRecord(item) &&
      !item.continuationItemRenderer &&
      !item.continuationItemViewModel,
  );
  return (
    rows.length > 0 &&
    !rows.some((item) => isRecord(item) && item.messageRenderer)
  );
}

export async function fetchPlaylistVideos(
  playlistId: string,
  options: YoutubeRequestOptions = {},
): Promise<PlaylistPage> {
  if (!isPlaylistId(playlistId)) throw new PlaylistUnavailableError();
  const reply = await postInnerTube(
    'browse',
    { browseId: `VL${playlistId}` },
    options,
  );
  if (!isRecord(reply) || !isRecord(reply.contents)) {
    if (isRefusal(reply)) throw new PlaylistUnavailableError();
    throw new Error('unreadable playlist reply');
  }
  const playlist = playlistOf(reply, playlistId);
  const items = listItems(reply.contents);
  const page = readVideoItems(items, { rowChannel: true });
  // Neither a video nor a name, or rows of which none is known: not an empty
  // list, a reply to retry.
  if (
    page.videos.length === 0 &&
    (playlist.title === '' || hasUnknownRows(items))
  ) {
    throw new Error('unreadable playlist reply');
  }
  return { playlist, ...page };
}

export async function fetchMorePlaylistVideos(
  continuation: string,
  options: YoutubeRequestOptions = {},
): Promise<PlaylistPage> {
  return {
    playlist: null,
    ...(await fetchNextVideoPage(continuation, options, { rowChannel: true })),
  };
}
