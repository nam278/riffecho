/**
 * The previous and next video around the one in the Player (mobile spec §6.3,
 * owner 2026-12-24): what the bar under the video says and where its two
 * buttons go. Next is the head of the queue, else the very next video of the
 * list, watched or not; a list is read only when a step is asked for.
 */
import {
  fromList,
  fromQueue,
  knownList,
  listId,
  listRef,
  openList,
  type AutoNextSession,
  type NextVideo,
} from '@/state/next-video';
import type { ListSource, VideoSource } from '@/state/video-source';
import { listPlace, videoCount } from '@/state/youtube-format';
import type { YoutubeSearchItem } from '@/state/youtube-search';

export type Step = 'previous' | 'next';

export type Playing = { videoId: string; source?: VideoSource };

export type VideoBarInfo = {
  kind: 'queue' | 'playlist' | 'channel';
  /** The list's name, or **Hàng chờ**. */
  name: string;
  /** `Video 2/155` and the like; '' when nothing is known. */
  place: string;
  /** Whether there may be a video that way. */
  previous: boolean;
  next: boolean;
};

/** Where the video is in a list, as far as memory tells: no request. */
function inList(
  session: AutoNextSession,
  videoId: string,
  source: ListSource,
) {
  const list = knownList(session, source);
  const index =
    list?.videos.findIndex((video) => video.videoId === videoId) ?? -1;
  const position =
    index >= 0
      ? index + 1
      : source.kind === 'playlist'
        ? source.row || source.linkIndex || null
        : source.row || null;
  const playable = (videos: readonly { videoId: string }[]) =>
    videos.some((video) => !session.refused.has(video.videoId));
  return {
    list,
    position,
    previous:
      index >= 0 ? playable(list!.videos.slice(0, index)) : position !== 1,
    next:
      index < 0 ||
      list!.continuation !== null ||
      playable(list!.videos.slice(index + 1)),
  };
}

/** Null when the video belongs to no list and nothing is queued. */
export function videoBarOf(
  session: AutoNextSession,
  { videoId, source }: Playing,
  queued: readonly YoutubeSearchItem[],
  /** The count of the saved playlist, for a list not read yet. */
  savedCount: number | null,
): VideoBarInfo | null {
  const waiting = `${queued.length} video`;
  if (source === undefined) {
    return queued.length === 0
      ? null
      : {
          kind: 'queue',
          name: 'Hàng chờ',
          place: waiting,
          previous: false,
          next: true,
        };
  }
  if (source.kind === 'queue') {
    const { after } = source;
    if (after === undefined && queued.length === 0) return null;
    return {
      kind: 'queue',
      name: 'Hàng chờ',
      place: queued.length > 0 ? waiting : 'Video cuối trong hàng chờ',
      previous: after !== undefined,
      next:
        queued.length > 0 ||
        (after?.source !== undefined &&
          inList(session, after.videoId, after.source).next),
    };
  }
  const { list, position, previous, next } = inList(session, videoId, source);
  const ends = { previous, next: queued.length > 0 || next };
  if (source.kind === 'channel') {
    return {
      kind: 'channel',
      name: source.name || list?.channel || 'Kênh YouTube',
      place: 'Video của kênh',
      ...ends,
    };
  }
  const count = (list && videoCount(list.videoCountText)) ?? savedCount;
  return {
    kind: 'playlist',
    name: source.title || list?.title || 'Playlist YouTube',
    place: listPlace(position, count),
    ...ends,
  };
}

/** The video beside `videoId` in its list; null past either end. */
async function beside(
  session: AutoNextSession,
  videoId: string,
  source: ListSource,
  step: Step,
  signal: AbortSignal,
): Promise<NextVideo | null> {
  const open = await openList(session, source.kind, listId(source), signal);
  while (!open.has(videoId) && (await open.more()));
  const at = open.get().videos.findIndex((video) => video.videoId === videoId);
  const place =
    (source.kind === 'playlist'
      ? source.row || source.linkIndex
      : source.row) || null;
  const way = step === 'next' ? 1 : -1;
  // Gone from the list: what followed it has moved into its place.
  let index =
    at >= 0
      ? at + way
      : place !== null
        ? place - (step === 'next' ? 1 : 2)
        : step === 'next'
          ? 0
          : -1;
  for (;;) {
    while (index >= open.get().videos.length && (await open.more()));
    const video = open.get().videos[index];
    if (index < 0 || video === undefined) return null;
    if (video.videoId !== videoId && !session.refused.has(video.videoId)) {
      return fromList(listRef(source), open.get(), index);
    }
    index += way;
  }
}

/** The video the queue started after, to go back to. */
function returnTo(
  session: AutoNextSession,
  videoId: string,
  source: ListSource | undefined,
): NextVideo {
  if (source !== undefined) {
    const list = knownList(session, source);
    const index =
      list?.videos.findIndex((video) => video.videoId === videoId) ?? -1;
    if (list && index >= 0) return fromList(listRef(source), list, index);
  }
  // It was played, so what is kept of it opens without a row.
  return {
    video: {
      videoId,
      title: '',
      channel: '',
      durationText: '',
      thumbnailUrl: '',
    },
    source,
    ...(source?.kind === 'playlist' && {
      playlist: {
        playlistId: source.playlistId,
        title: source.title ?? '',
        channel: '',
        videoCount: null,
        position: source.row || null,
      },
    }),
  };
}

/** Null when there is no video that way. Rejects when a list cannot be read. */
export async function findStep(
  session: AutoNextSession,
  at: Playing,
  step: Step,
  signal: AbortSignal,
): Promise<NextVideo | null> {
  const queued = session.queue.items()[0];
  if (step === 'next' && queued !== undefined) return fromQueue(queued, at);
  const { source, videoId } = at;
  if (source === undefined) return null;
  if (source.kind !== 'queue') {
    return beside(session, videoId, source, step, signal);
  }
  const { after } = source;
  if (after === undefined) return null;
  if (step === 'previous') {
    return returnTo(session, after.videoId, after.source);
  }
  return after.source
    ? beside(session, after.videoId, after.source, 'next', signal)
    : null;
}
