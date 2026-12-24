/**
 * What plays after a video ends in Xem (mobile spec §6.3, **Tự chuyển
 * video**): what was queued (**Phát tiếp theo**), else the row after it in the
 * open playlist, else in its channel. A finished playlist stops. List pages and the videos already played live in
 * app-session memory only, and a request is made only for what is missing to
 * answer. Every request here is sent only while the learner's switch is on.
 */
import {
  fetchVideoChannelId,
  TRANSCRIPT_FETCH_TIMEOUT_MS,
  type TranscriptVideoDetails,
} from '@riff/lib/background-transcript';
import type { RiffStorage } from '@riff/lib/storage';

import { hedgedFetch } from '@/platform/hedge';
import { nativeFetch } from '@/platform/native-http';
import { viewId, type ListView } from '@/state/browse';
import { knownChannel, rememberChannel } from '@/state/channel-ids';
import { prepareUrlOpen } from '@/state/library';
import { createPlayQueue, type PlayQueue } from '@/state/play-queue';
import type { PlaylistOpen } from '@/state/playlist-recents';
import type { ListSource, VideoSource } from '@/state/video-source';
import {
  ChannelNotFoundError,
  fetchChannelVideos,
  fetchMoreChannelVideos,
} from '@/state/youtube-channel';
import { clockMs, videoCount } from '@/state/youtube-format';
import {
  fetchMorePlaylistVideos,
  fetchPlaylistVideos,
  PlaylistUnavailableError,
} from '@/state/youtube-playlist';
import type { YoutubeSearchItem } from '@/state/youtube-search';
import { isForeignDuration } from '@/state/watch';

/** Most further pages asked for to answer once. */
const MAX_PAGES = 10;
/** The ended state is only believed this close to the end. */
const END_SLACK_MS = 5_000;
const ENDED = 0;

/**
 * Whether the player's state is the video's own end. Not an ad's (its length
 * is not the video's), not a video never seen playing (a late event of the
 * last one), and never when the video's length is unknown.
 */
export function isVideoEnd({
  state,
  played,
  storedMs,
  reportedMs,
  timeMs,
}: {
  state: number;
  /** The video itself has been seen playing in this player. */
  played: boolean;
  storedMs: number;
  reportedMs: number;
  timeMs: number;
}): boolean {
  return (
    state === ENDED &&
    played &&
    storedMs > 0 &&
    reportedMs > 0 &&
    !isForeignDuration(storedMs, reportedMs) &&
    timeMs >= reportedMs - END_SLACK_MS
  );
}

type ListKind = ListSource['kind'];

type List = {
  videos: YoutubeSearchItem[];
  continuation: string | null;
  /** The channel's name, or the playlist's owner; '' when unknown. */
  channel: string;
  /** A playlist's name; '' for a channel. */
  title: string;
  videoCountText: string;
};

export type AutoNextSession = {
  /** Videos played, or found unplayable, this app session. */
  done: Set<string>;
  lists: Map<string, List>;
  /** Videos in a row that could not be played. */
  failures: number;
  /** What the learner lined up, played first. */
  queue: PlayQueue;
};

export function createAutoNextSession(): AutoNextSession {
  return {
    done: new Set(),
    lists: new Map(),
    failures: 0,
    queue: createPlayQueue(),
  };
}

const listKey = (kind: ListKind, id: string) => `${kind}:${id}`;

/** Keep the list a video was picked in: its pages are not asked for again. */
export function rememberView(
  session: AutoNextSession,
  view: ListView | null,
): void {
  if (view === null || view.status !== 'ready') return;
  session.lists.set(listKey(view.kind, viewId(view)), {
    videos: view.videos,
    continuation: view.continuation,
    ...(view.kind === 'channel'
      ? { channel: view.channel.name, title: '', videoCountText: '' }
      : {
          channel: view.playlist.channel,
          title: view.playlist.title,
          videoCountText: view.playlist.videoCountText,
        }),
  });
}

/**
 * Where the next video is in a list: the first one not done after the current
 * video. A list that does not have it is taken up at `place`, the place it
 * had (1 = first), where what followed it now is; else from the top. -1 when
 * none is left.
 */
export function pickNext(
  videos: readonly { videoId: string }[],
  afterId: string,
  done: ReadonlySet<string>,
  place?: number,
): number {
  const listed = videos.findIndex((video) => video.videoId === afterId);
  const from = listed >= 0 ? listed + 1 : place ? place - 1 : 0;
  return videos.findIndex(
    (video, index) =>
      index >= from && video.videoId !== afterId && !done.has(video.videoId),
  );
}

export type StopReason =
  | 'playlist-end'
  | 'channel-end'
  | 'no-channel'
  /** A list request failed. */
  | 'failed'
  /** YouTube will not show the list. */
  | 'gone'
  /** Too many videos in a row could not be played. */
  | 'unplayable';

export type NextVideo = {
  video: YoutubeSearchItem;
  source: VideoSource;
  /** What the row showed, for a video whose captions do not load. */
  row: TranscriptVideoDetails;
  /** Set for a playlist: its recents row moves on to this video. */
  playlist?: PlaylistOpen;
};

export type NextStep = { next: NextVideo } | { stop: StopReason };

async function firstPage(
  kind: ListKind,
  id: string,
  signal: AbortSignal,
): Promise<List> {
  if (kind === 'channel') {
    const page = await fetchChannelVideos(id, { signal });
    return {
      videos: page.videos,
      continuation: page.continuation,
      channel: page.channel?.name ?? '',
      title: '',
      videoCountText: '',
    };
  }
  const page = await fetchPlaylistVideos(id, { signal });
  return {
    videos: page.videos,
    continuation: page.continuation,
    channel: page.playlist?.channel ?? '',
    title: page.playlist?.title ?? '',
    videoCountText: page.playlist?.videoCountText ?? '',
  };
}

async function withNextPage(
  kind: ListKind,
  list: List,
  token: string,
  signal: AbortSignal,
): Promise<List> {
  const fetchMore =
    kind === 'channel' ? fetchMoreChannelVideos : fetchMorePlaylistVideos;
  const page = await fetchMore(token, { signal });
  const seen = new Set(list.videos.map((video) => video.videoId));
  return {
    ...list,
    videos: [
      ...list.videos,
      ...page.videos.filter((video) => !seen.has(video.videoId)),
    ],
    continuation: page.continuation,
  };
}

/** The list and the place of the next video in it, reading what it takes. */
async function placeAfter(
  session: AutoNextSession,
  kind: ListKind,
  id: string,
  videoId: string,
  place: number | undefined,
  signal: AbortSignal,
): Promise<{ list: List; index: number }> {
  const key = listKey(kind, id);
  let list = session.lists.get(key) ?? (await firstPage(kind, id, signal));
  session.lists.set(key, list);
  let pages = 0;
  const more = async () => {
    if (list.continuation === null || pages >= MAX_PAGES) return false;
    pages += 1;
    list = await withNextPage(kind, list, list.continuation, signal);
    session.lists.set(key, list);
    return true;
  };
  // A playlist has an order to keep, so the current video is looked for; a
  // channel without it on its first page starts from the newest.
  const listed = () => list.videos.some((video) => video.videoId === videoId);
  while (kind === 'playlist' && !listed() && (await more()));
  let index = pickNext(list.videos, videoId, session.done, place);
  while (index < 0 && (await more())) {
    index = pickNext(list.videos, videoId, session.done, place);
  }
  return { list, index };
}

async function channelOf(
  videoId: string,
  signal: AbortSignal,
): Promise<string | null> {
  const known = knownChannel(videoId);
  if (known !== null) return known;
  const read = await fetchVideoChannelId(videoId, {
    fetch: hedgedFetch(nativeFetch, signal),
    timeoutMs: TRANSCRIPT_FETCH_TIMEOUT_MS,
  });
  rememberChannel(videoId, read);
  return read;
}

/** What a row showed; a list's rows do not repeat the channel. */
function rowOf(
  video: YoutubeSearchItem,
  channel: string,
): TranscriptVideoDetails {
  return {
    videoId: video.videoId,
    title: video.title,
    channel: video.channel || channel,
    durationMs: clockMs(video.durationText),
    thumbnailUrl: video.thumbnailUrl,
  };
}

export async function findNext(
  session: AutoNextSession,
  after: { videoId: string; source?: VideoSource },
  signal: AbortSignal,
): Promise<NextStep> {
  // Where the lists stand: before the queue, while a queued video plays.
  const anchor =
    after.source?.kind === 'queue'
      ? after.source.after
      : { videoId: after.videoId, source: after.source };
  // Read before anything is awaited: the caller watches for changes.
  const queued = session.queue.items()[0];
  if (queued !== undefined) {
    return {
      next: {
        video: queued,
        row: rowOf(queued, ''),
        source: { kind: 'queue', after: anchor },
      },
    };
  }
  const { videoId, source } = anchor;
  try {
    const kind = source?.kind ?? 'channel';
    const id =
      source === undefined
        ? await channelOf(videoId, signal)
        : source.kind === 'channel'
          ? source.channelId
          : source.playlistId;
    if (id === null) return { stop: 'no-channel' };
    // A playlist has places; a channel without the video starts from the top.
    const place =
      source?.kind === 'playlist'
        ? (source.row || source.linkIndex) ?? undefined
        : undefined;
    const { list, index } = await placeAfter(
      session,
      kind,
      id,
      videoId,
      place,
      signal,
    );
    const video = list.videos[index];
    if (video === undefined) {
      return { stop: kind === 'playlist' ? 'playlist-end' : 'channel-end' };
    }
    const row = rowOf(video, list.channel);
    const row1 = index + 1;
    if (kind === 'channel') {
      rememberChannel(video.videoId, id);
      const name = list.channel || (source?.kind === 'channel' ? source.name : '');
      return {
        next: {
          video,
          row,
          source: { kind: 'channel', channelId: id, name, row: row1 },
        },
      };
    }
    const title =
      list.title || (source?.kind === 'playlist' ? (source.title ?? '') : '');
    return {
      next: {
        video,
        row,
        source: {
          kind: 'playlist',
          playlistId: id,
          title: title || null,
          row: row1,
          linkIndex: null,
        },
        playlist: {
          playlistId: id,
          title,
          channel: list.channel,
          videoCount: videoCount(list.videoCountText),
          position: row1,
        },
      },
    };
  } catch (error) {
    return {
      stop:
        error instanceof PlaylistUnavailableError ||
        error instanceof ChannelNotFoundError
          ? 'gone'
          : 'failed',
    };
  }
}

/**
 * Read the video's captions and record the open, as a tapped row would be.
 * `unplayable`: it needs a login, is live, or may not play outside YouTube;
 * nothing is kept of it.
 */
export async function openNext(
  storage: RiffStorage,
  next: NextVideo,
  signal: AbortSignal,
): Promise<'opened' | 'unplayable'> {
  const result = await prepareUrlOpen(
    storage,
    `https://www.youtube.com/watch?v=${next.video.videoId}`,
    signal,
    next.row,
    next.playlist,
    { playableOnly: true },
  );
  return result.ok ? 'opened' : 'unplayable';
}
