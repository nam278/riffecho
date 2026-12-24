/**
 * The videos around the one playing (mobile spec §6.3): what plays after a
 * video ends in Xem (**Tự chuyển video**) — the queue (**Thêm vào hàng chờ**),
 * else the row after it in the open playlist, else in its channel; a finished
 * playlist stops — and the lists the bar and its sheet read on the learner's
 * tap. List pages and the videos already played live in app-session memory
 * only, and a request is made only for what is missing to answer. What runs
 * by itself asks only while the switch is on; the queue also plays with it off.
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
import { createSleepTimer, type SleepTimer } from '@/state/sleep-timer';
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

export type ListKind = ListSource['kind'];

export type List = {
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
  /** Videos a tap found it cannot play: a step passes over them. */
  refused: Set<string>;
  /** What the learner lined up, played first. */
  queue: PlayQueue;
  /** **Hẹn giờ tắt**: never stored. */
  sleep: SleepTimer;
};

export function createAutoNextSession(): AutoNextSession {
  return {
    done: new Set(),
    lists: new Map(),
    failures: 0,
    refused: new Set(),
    queue: createPlayQueue(),
    sleep: createSleepTimer(),
  };
}

const listKey = (kind: ListKind, id: string) => `${kind}:${id}`;

export const listId = (source: ListSource) =>
  source.kind === 'channel' ? source.channelId : source.playlistId;

/** The list as far as it was read this app session. */
export function knownList(
  session: AutoNextSession,
  source: ListSource,
): List | undefined {
  return session.lists.get(listKey(source.kind, listId(source)));
}

/** Keep the list a video was picked in: its pages are not asked for again. */
export function rememberView(
  session: AutoNextSession,
  view: ListView | null,
): void {
  if (view === null || view.status !== 'ready') return;
  const key = listKey(view.kind, viewId(view));
  // Read further before (a long playlist): the fewer rows would lose that.
  // A row it lacks (a new upload) means the list has changed since.
  const known = session.lists.get(key);
  if (
    known &&
    known.videos.length > view.videos.length &&
    view.videos.every((video) =>
      known.videos.some((kept) => kept.videoId === video.videoId),
    )
  ) {
    return;
  }
  session.lists.set(key, {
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
  /** Absent for a lone video gone back to. */
  source?: VideoSource;
  /** What the row showed, for a video whose captions do not load. */
  row?: TranscriptVideoDetails;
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

/**
 * A list, from the session or its first page, and a way to read on. Both go
 * back into the session. Past `MAX_PAGES` further pages `more` rejects: the
 * list has not ended, and the next call reads on from there.
 */
export async function openList(
  session: AutoNextSession,
  kind: ListKind,
  id: string,
  signal: AbortSignal,
) {
  const key = listKey(kind, id);
  let list = session.lists.get(key) ?? (await firstPage(kind, id, signal));
  session.lists.set(key, list);
  let pages = 0;
  return {
    get: () => list,
    has: (videoId: string) =>
      list.videos.some((video) => video.videoId === videoId),
    /** False when the list has no more pages. */
    async more(): Promise<boolean> {
      if (list.continuation === null) return false;
      if (pages >= MAX_PAGES) throw new Error('list-too-long');
      pages += 1;
      list = await withNextPage(kind, list, list.continuation, signal);
      session.lists.set(key, list);
      return true;
    },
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
  const open = await openList(session, kind, id, signal);
  // A playlist has an order to keep, so the current video is looked for; a
  // channel without it on its first page starts from the newest.
  while (kind === 'playlist' && !open.has(videoId) && (await open.more()));
  let index = pickNext(open.get().videos, videoId, session.done, place);
  while (index < 0 && (await open.more())) {
    index = pickNext(open.get().videos, videoId, session.done, place);
  }
  return { list: open.get(), index };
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
export function rowOf(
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

/** The video at `index` of a list, with where it is from. */
export function fromList(
  source: { kind: ListKind; id: string; name?: string; title?: string | null },
  list: List,
  index: number,
): NextVideo {
  const video = list.videos[index]!;
  const row = rowOf(video, list.channel);
  const place = index + 1;
  if (source.kind === 'channel') {
    rememberChannel(video.videoId, source.id);
    const name = list.channel || source.name || '';
    return {
      video,
      row,
      source: { kind: 'channel', channelId: source.id, name, row: place },
    };
  }
  const title = list.title || source.title || '';
  return {
    video,
    row,
    source: {
      kind: 'playlist',
      playlistId: source.id,
      title: title || null,
      row: place,
      linkIndex: null,
    },
    playlist: {
      playlistId: source.id,
      title,
      channel: list.channel,
      videoCount: videoCount(list.videoCountText),
      position: place,
    },
  };
}

/** A list source as `fromList` takes it. */
export function listRef(source: ListSource) {
  return source.kind === 'channel'
    ? { kind: source.kind, id: source.channelId, name: source.name }
    : { kind: source.kind, id: source.playlistId, title: source.title };
}

/** The queued video, remembering where the lists stand. */
export function fromQueue(
  queued: YoutubeSearchItem,
  after: { videoId: string; source?: VideoSource },
): NextVideo {
  const { source, videoId } = after;
  return {
    video: queued,
    row: rowOf(queued, ''),
    source: {
      kind: 'queue',
      after:
        source?.kind === 'queue' ? source.after : { videoId, source },
    },
  };
}

export async function findNext(
  session: AutoNextSession,
  after: { videoId: string; source?: VideoSource },
  signal: AbortSignal,
): Promise<NextStep> {
  // Read before anything is awaited: the caller watches for changes.
  const queued = session.queue.items()[0];
  if (queued !== undefined) return { next: fromQueue(queued, after) };
  // Where the lists stand: before the queue, while a queued video plays. One
  // queued on Home has nothing before it and counts as a lone video.
  const from = after.source;
  const { videoId, source } =
    from?.kind === 'queue'
      ? (from.after ?? { videoId: after.videoId, source: undefined })
      : { videoId: after.videoId, source: from };
  try {
    const kind = source?.kind ?? 'channel';
    const id =
      source === undefined
        ? await channelOf(videoId, signal)
        : listId(source);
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
    if (list.videos[index] === undefined) {
      return { stop: kind === 'playlist' ? 'playlist-end' : 'channel-end' };
    }
    return {
      next: fromList(
        source === undefined ? { kind, id } : listRef(source),
        list,
        index,
      ),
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
