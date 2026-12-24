/**
 * Going back to a playlist from the recents (mobile spec §6.2): the list is
 * asked for again on that tap, and the video the learner was on opens with
 * it. Only the saved entry is kept on the device, so a video that is gone is
 * found by the place it had.
 */
import type { PracticeMode } from '@riff/lib/modes';
import type { TranscriptFailureReason } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';

import { mobileStorageArea } from '@/platform/storage';
import { openKeptFromPlaylist, prepareUrlOpen } from '@/state/library';
import {
  updatePlaylist,
  type PlaylistEntry,
  type PlaylistOpen,
} from '@/state/playlist-recents';
import type { VideoSource } from '@/state/video-source';
import { clockMs, videoCount } from '@/state/youtube-format';
import {
  fetchMorePlaylistVideos,
  fetchPlaylistVideos,
  PlaylistUnavailableError,
  type PlaylistPage,
} from '@/state/youtube-playlist';
import type { YoutubeSearchItem } from '@/state/youtube-search';

/** Why the list could not be used; the video opens all the same. */
export type PlaylistNotice = 'failed' | 'missing' | 'empty';

/** A video is called gone once the list is read this far past its place. */
const PAST_PLACE = 100;
/** Most pages asked for on one tap: about a thousand videos. */
const MAX_PAGES = 10;
/** All those pages on a tap; past it the video opens without the list. */
const LIST_DEADLINE_MS = 6_000;

type List = {
  playlist: NonNullable<PlaylistPage['playlist']>;
  videos: YoutubeSearchItem[];
  /** Nothing more to read before `videoId` can be called gone. */
  settled: boolean;
};

/** The list, as far as it takes to find the video the learner was on. */
async function readList(
  playlistId: string,
  videoId: string,
  position: number | null,
  signal: AbortSignal | undefined,
): Promise<List> {
  const first = await fetchPlaylistVideos(playlistId, { signal });
  const videos = [...first.videos];
  let token = first.continuation;
  const found = () => videos.some((video) => video.videoId === videoId);
  const past = () =>
    position !== null && videos.length >= position + PAST_PLACE;
  for (let page = 1; page < MAX_PAGES && token && !found() && !past(); page++) {
    const next = await fetchMorePlaylistVideos(token, { signal });
    videos.push(...next.videos);
    token = next.continuation;
  }
  return {
    playlist: first.playlist as List['playlist'],
    videos,
    settled: token === null || past(),
  };
}

/** `readList`, given up after the deadline or when the learner leaves. */
async function readListInTime(
  playlistId: string,
  videoId: string,
  position: number | null,
  leave: AbortSignal | undefined,
): Promise<List> {
  const wait = new AbortController();
  const giveUp = () => wait.abort();
  const timer = setTimeout(giveUp, LIST_DEADLINE_MS);
  leave?.addEventListener('abort', giveUp, { once: true });
  if (leave?.aborted) giveUp();
  try {
    return await readList(playlistId, videoId, position, wait.signal);
  } finally {
    clearTimeout(timer);
    leave?.removeEventListener('abort', giveUp);
  }
}

function noticeOf(error: unknown): PlaylistNotice {
  return error instanceof PlaylistUnavailableError ? 'missing' : 'failed';
}

/** What the reply says, over what was saved. */
function details(
  entry: PlaylistEntry,
  list: List,
): Pick<PlaylistEntry, 'title' | 'channel' | 'videoCount'> {
  return {
    title: list.playlist.title || entry.title,
    channel: list.playlist.channel || entry.channel,
    videoCount: videoCount(list.playlist.videoCountText) ?? entry.videoCount,
  };
}

export type PlaylistResume =
  | {
      ok: true;
      videoId: string;
      mode: PracticeMode;
      source: VideoSource;
      notice: PlaylistNotice | null;
    }
  | { ok: false; reason: 'invalid-url' | TranscriptFailureReason };

/** The pages of the list the screen already shows. */
export type ShownList = Pick<List, 'playlist' | 'videos'> & {
  continuation: string | null;
};

/**
 * `shown` is used as it is when it answers for the video: it lists it, or it
 * is the whole list. Else the list is read.
 */
export async function resumePlaylist(
  storage: RiffStorage,
  entry: PlaylistEntry,
  signal?: AbortSignal,
  shown?: ShownList,
): Promise<PlaylistResume> {
  let list: List | null = null;
  let notice: PlaylistNotice | null = null;
  const whole = shown?.continuation === null;
  try {
    list =
      shown &&
      (whole || shown.videos.some((video) => video.videoId === entry.videoId))
        ? { ...shown, settled: whole }
        : await readListInTime(
            entry.playlistId,
            entry.videoId,
            entry.position,
            signal,
          );
    if (list.videos.length === 0) notice = 'empty';
  } catch (error) {
    notice = noticeOf(error);
  }
  // Left while the list loaded: nothing is opened or written.
  if (signal?.aborted) return { ok: false, reason: 'fetch-failed' };

  let videoId = entry.videoId;
  let position = entry.position;
  let row: YoutubeSearchItem | undefined;
  if (list !== null && notice === null) {
    let index = list.videos.findIndex((video) => video.videoId === videoId);
    if (index < 0 && list.settled) {
      // Gone: what followed it has moved into its place.
      index = Math.min((entry.position ?? 1) - 1, list.videos.length - 1);
    }
    row = list.videos[index];
    if (row !== undefined) {
      videoId = row.videoId;
      position = index + 1;
    }
  }

  const { title, channel, videoCount: total } =
    list === null ? entry : details(entry, list);
  const open: PlaylistOpen = {
    playlistId: entry.playlistId,
    title,
    channel,
    videoCount: total,
    position,
  };
  const source: VideoSource = {
    kind: 'playlist',
    playlistId: entry.playlistId,
    title: open.title || null,
    row: row === undefined ? null : position,
    linkIndex: null,
  };
  const kept = await openKeptFromPlaylist(
    storage,
    videoId,
    open,
    signal,
  ).catch(() => null);
  if (kept !== null) {
    return { ok: true, videoId, mode: kept, source, notice };
  }
  const result = await prepareUrlOpen(
    storage,
    `https://www.youtube.com/watch?v=${videoId}`,
    signal,
    // Without the list's row, a video that is not kept needs a reply to open.
    row && {
      videoId,
      title: row.title,
      channel: row.channel || open.channel,
      durationMs: clockMs(row.durationText),
      thumbnailUrl: row.thumbnailUrl,
    },
    open,
  );
  return result.ok
    ? { ok: true, videoId, mode: result.mode, source, notice }
    : result;
}

/**
 * What Thử lại found: still a notice, or the list, with its name and the place
 * of the video on screen (each null when the list does not say).
 */
export type PlaylistReload =
  | { notice: PlaylistNotice }
  | { notice: null; title: string | null; row: number | null };

/** Thử lại, with the video already on screen. */
export async function reloadPlaylist(
  playlistId: string,
  videoId: string,
  signal?: AbortSignal,
): Promise<PlaylistReload> {
  let list: List;
  try {
    list = await readList(playlistId, videoId, null, signal);
  } catch (error) {
    return { notice: noticeOf(error) };
  }
  if (signal?.aborted) return { notice: 'failed' };
  if (list.videos.length === 0) return { notice: 'empty' };
  const index = list.videos.findIndex((video) => video.videoId === videoId);
  await updatePlaylist(mobileStorageArea, playlistId, (entry) => ({
    ...entry,
    ...details(entry, list),
    position:
      index >= 0 && entry.videoId === videoId ? index + 1 : entry.position,
  })).catch(() => undefined);
  return {
    notice: null,
    title: list.playlist.title || null,
    row: index >= 0 ? index + 1 : null,
  };
}
