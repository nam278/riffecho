/**
 * The playlists the learner studies (mobile spec §6.2): one entry each, with
 * the video they are on. Never the list of videos, which is asked for again
 * on a tap. Under their own mobile key, so older builds read everything else
 * as before.
 */
import { z } from 'zod';

import type { StorageAreaLike } from '@riff/lib/storage';

import { isPlaylistId } from '@/state/innertube';

export const PLAYLISTS_KEY = 'mobile:playlists';
export const MAX_PLAYLISTS = 10;
/** Above the videos the app can keep (50 stored + 20 without sentences). */
const MAX_MARKS = 100;

const time = z.number().finite().nonnegative();
const count = z.number().int().positive();
const videoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/);

const entrySchema = z.strictObject({
  playlistId: z.string().refine(isPlaylistId),
  /** '' until a reply names it (a pasted link). */
  title: z.string(),
  channel: z.string(),
  /** As YouTube counts, hidden videos included; null when unknown. */
  videoCount: count.nullable(),
  /** The video the learner is on. */
  videoId,
  videoTitle: z.string().min(1),
  thumbnailUrl: z.string(),
  /** Its place in the list, 1 = first; null when unknown. */
  position: count.nullable(),
  lastOpenedAt: time,
});

/**
 * A video that was opened from a playlist. `aloneAt` is when it was last
 * opened by itself, which is the time of its own row; null = it has no row.
 */
const markSchema = z.strictObject({
  videoId,
  aloneAt: time.nullable(),
});

export type PlaylistEntry = z.infer<typeof entrySchema>;
type Mark = z.infer<typeof markSchema>;
export type Playlists = { playlists: PlaylistEntry[]; videos: Mark[] };

/** What the way in knows about the playlist a video is opened from. */
export type PlaylistOpen = Pick<
  PlaylistEntry,
  'playlistId' | 'title' | 'channel' | 'videoCount' | 'position'
>;

/** The video's own record before this open. */
export type BeforeOpen = { stored: boolean; openedAt: number };

type Area = Pick<StorageAreaLike, 'get' | 'set'>;

/** One key holds everything, so reads and writes take turns. */
let turn: Promise<unknown> = Promise.resolve();

function queued<T>(task: () => Promise<T>): Promise<T> {
  const run = turn.then(task, task);
  turn = run.catch(() => undefined);
  return run;
}

function valid<T>(schema: z.ZodType<T>, list: unknown): T[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

async function read(area: Area): Promise<Playlists> {
  const value = (await area.get(PLAYLISTS_KEY))[PLAYLISTS_KEY] as
    | Partial<Record<keyof Playlists, unknown>>
    | undefined;
  return {
    playlists: valid(entrySchema, value?.playlists),
    videos: valid(markSchema, value?.videos),
  };
}

/** Change what is stored; `change` returning null writes nothing. */
function update(
  area: Area,
  change: (saved: Playlists) => Playlists | null,
): Promise<void> {
  return queued(async () => {
    const next = change(await read(area));
    if (next === null) return;
    await area.set({
      [PLAYLISTS_KEY]: {
        playlists: [...next.playlists]
          .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
          .slice(0, MAX_PLAYLISTS),
        videos: next.videos.slice(0, MAX_MARKS),
      },
    });
  });
}

export function readPlaylists(area: Area): Promise<Playlists> {
  return queued(() => read(area));
}

/**
 * A video was opened from a playlist: its playlist row takes it, and it gets
 * no row of its own that it did not have.
 */
export function recordPlaylistOpen(
  area: Area,
  open: PlaylistOpen,
  video: { videoId: string; title: string; thumbnailUrl: string },
  before: BeforeOpen,
  now: number,
): Promise<void> {
  return update(area, ({ playlists, videos }) => {
    const old = playlists.find((entry) => entry.playlistId === open.playlistId);
    const entry = entrySchema.parse({
      playlistId: open.playlistId,
      title: open.title || old?.title || '',
      channel: open.channel || old?.channel || '',
      videoCount: open.videoCount ?? old?.videoCount ?? null,
      videoId: video.videoId,
      videoTitle: video.title,
      thumbnailUrl: video.thumbnailUrl,
      // A place belongs to one video.
      position:
        open.position ??
        (old?.videoId === video.videoId ? old.position : null),
      lastOpenedAt: now,
    });
    const mark = videos.find((item) => item.videoId === video.videoId);
    const aloneAt = !before.stored
      ? null
      : mark
        ? mark.aloneAt
        : before.openedAt || null;
    return {
      playlists: [entry, ...playlists.filter((item) => item !== old)],
      videos: [
        { videoId: video.videoId, aloneAt },
        ...videos.filter((item) => item !== mark),
      ],
    };
  });
}

/** A video was opened by itself. Without a mark it has its row already. */
export function recordAloneOpen(
  area: Area,
  id: string,
  now: number,
): Promise<void> {
  return update(area, ({ playlists, videos }) =>
    videos.some((mark) => mark.videoId === id)
      ? {
          playlists,
          videos: [
            { videoId: id, aloneAt: now },
            ...videos.filter((mark) => mark.videoId !== id),
          ],
        }
      : null,
  );
}

/** What a reply said about a saved playlist; never brings a deleted one back. */
export function updatePlaylist(
  area: Area,
  playlistId: string,
  change: (entry: PlaylistEntry) => PlaylistEntry,
): Promise<void> {
  return update(area, ({ playlists, videos }) => ({
    playlists: playlists.map((entry) =>
      entry.playlistId === playlistId
        ? entrySchema.parse(change(entry))
        : entry,
    ),
    videos,
  }));
}

/** The row only: the videos keep their progress, and stay without a row. */
export function removePlaylist(area: Area, playlistId: string): Promise<void> {
  return update(area, ({ playlists, videos }) => ({
    playlists: playlists.filter((entry) => entry.playlistId !== playlistId),
    videos,
  }));
}

/** The video was deleted. */
export function removeVideoMark(area: Area, id: string): Promise<void> {
  return update(area, ({ playlists, videos }) =>
    videos.some((mark) => mark.videoId === id)
      ? { playlists, videos: videos.filter((mark) => mark.videoId !== id) }
      : null,
  );
}
