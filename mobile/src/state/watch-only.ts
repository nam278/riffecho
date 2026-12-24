/**
 * Videos with no stored sentences: no English captions, or captions that did
 * not load (mobile spec §6.3/§7.6, owner 2026-12-24). Xem still plays them.
 * They live under their own key, newest first, because the shared `video:*`
 * record needs at least one sentence; older builds ignore the key.
 */
import { z } from 'zod';

import type { TranscriptVideoDetails } from '@riff/lib/background-transcript';
import type { TranscriptFailureReason } from '@riff/lib/messages';
import {
  type StorageAreaLike,
  type VideoRecord,
} from '@riff/lib/storage';
import { PARSER_VERSION } from '@riff/lib/youtube';

export const WATCH_ONLY_KEY = 'mobile:watch-only';
/** Few, beside the stored videos: those never give way to these. */
export const MAX_WATCH_ONLY = 20;
/** A position this close to the end starts the video over. */
const RESUME_TAIL_MS = 10_000;

/**
 * Why there are no sentences. `no-captions` is what YouTube answered; every
 * other reason is a request that failed and is worth another try.
 */
const CAPTION_GAPS = [
  'no-captions',
  'blocked',
  'empty-track',
  'parse-failed',
  'fetch-failed',
] as const;

export type CaptionGap = (typeof CAPTION_GAPS)[number];

/** Null for the failures that leave nothing to watch (login, live). */
export function asCaptionGap(
  reason: TranscriptFailureReason,
): CaptionGap | null {
  return CAPTION_GAPS.find((gap) => gap === reason) ?? null;
}

const time = z.number().finite().nonnegative();

const watchOnlySchema = z.object({
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  title: z.string().min(1),
  channel: z.string(),
  durationMs: time,
  thumbnailUrl: z.string(),
  playableInEmbed: z.literal(false).optional(),
  captionGap: z.enum(CAPTION_GAPS),
  /** Where Xem left off. */
  positionMs: time,
  lastOpenedAt: time,
  /** When the captions were last asked for. */
  checkedAt: time,
});

export type WatchOnlyVideo = z.infer<typeof watchOnlySchema>;

type Area = Pick<StorageAreaLike, 'get' | 'set'>;

/** One key holds every entry, so reads and writes take turns. */
let turn: Promise<unknown> = Promise.resolve();

function queued<T>(task: () => Promise<T>): Promise<T> {
  const run = turn.then(task, task);
  turn = run.catch(() => undefined);
  return run;
}

async function read(area: Area): Promise<WatchOnlyVideo[]> {
  const value = (await area.get(WATCH_ONLY_KEY))[WATCH_ONLY_KEY];
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const parsed = watchOnlySchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

async function write(area: Area, videos: WatchOnlyVideo[]): Promise<void> {
  await area.set({
    [WATCH_ONLY_KEY]: [...videos]
      .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
      .slice(0, MAX_WATCH_ONLY),
  });
}

export function listWatchOnly(area: Area): Promise<WatchOnlyVideo[]> {
  return queued(() => read(area));
}

export async function getWatchOnly(
  area: Area,
  videoId: string,
): Promise<WatchOnlyVideo | null> {
  const videos = await listWatchOnly(area);
  return videos.find((video) => video.videoId === videoId) ?? null;
}

/** Add or replace a video; the position already stored is kept. */
export function putWatchOnly(
  area: Area,
  video: Omit<WatchOnlyVideo, 'positionMs'>,
): Promise<void> {
  return queued(async () => {
    const videos = await read(area);
    const old = videos.find((entry) => entry.videoId === video.videoId);
    await write(area, [
      watchOnlySchema.parse({ ...video, positionMs: old?.positionMs ?? 0 }),
      ...videos.filter((entry) => entry !== old),
    ]);
  });
}

/** Change a video that is still kept; never brings a deleted one back. */
export function updateWatchOnly(
  area: Area,
  videoId: string,
  change: (video: WatchOnlyVideo) => WatchOnlyVideo,
): Promise<void> {
  return queued(async () => {
    const videos = await read(area);
    if (!videos.some((video) => video.videoId === videoId)) return;
    await write(
      area,
      videos.map((video) =>
        video.videoId === videoId
          ? watchOnlySchema.parse(change(video))
          : video,
      ),
    );
  });
}

export function removeWatchOnly(area: Area, videoId: string): Promise<void> {
  return queued(async () => {
    const videos = await read(area);
    const rest = videos.filter((video) => video.videoId !== videoId);
    if (rest.length < videos.length) await write(area, rest);
  });
}

/** Where to start again: the stored position, or 0 near the end. */
export function resumePositionMs(
  positionMs: number,
  durationMs: number,
): number {
  return durationMs > 0 && positionMs >= durationMs - RESUME_TAIL_MS
    ? 0
    : positionMs;
}

/** The record the Player reads, with no sentences; never written to `video:*`. */
export function watchOnlyRecord(video: TranscriptVideoDetails): VideoRecord {
  return {
    videoId: video.videoId,
    title: video.title,
    channel: video.channel,
    durationMs: video.durationMs,
    thumbnailUrl: video.thumbnailUrl,
    ...(video.playableInEmbed === false ? { playableInEmbed: false } : {}),
    transcript: {
      segments: [],
      track: 'asr',
      format: 'srv3',
      lang: 'en',
      fetchedAt: 0,
      parserVersion: PARSER_VERSION,
    },
  };
}
