/**
 * Pinned rows of the Học page (mobile-only): videos and studied playlists
 * the learner pins to the top of the recents. Under its own mobile key so
 * older builds read everything else as before.
 */
import { z } from 'zod';

import type { StorageAreaLike } from '@riff/lib/storage';

import { isPlaylistId } from '@/state/innertube';
import { turns, validEntries } from '@/state/kept-list';

export const PINS_KEY = 'mobile:pins';
const MAX_PINNED_VIDEOS = 300;
const MAX_PINNED_PLAYLISTS = 10;

const videoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/);
const playlistId = z.string().refine(isPlaylistId);

const pinsSchema = z.strictObject({
  videos: z.array(videoId).max(MAX_PINNED_VIDEOS),
  playlists: z.array(playlistId).max(MAX_PINNED_PLAYLISTS),
});

export type Pins = z.infer<typeof pinsSchema>;
export type PinKind = 'video' | 'playlist';

type Area = Pick<StorageAreaLike, 'get' | 'set'>;

const queued = turns();

async function read(area: Area): Promise<Pins> {
  const value = (await area.get(PINS_KEY))[PINS_KEY] as
    | Partial<Record<keyof Pins, unknown>>
    | undefined;
  return pinsSchema.parse({
    videos: validEntries(videoId, value?.videos).slice(0, MAX_PINNED_VIDEOS),
    playlists: validEntries(playlistId, value?.playlists).slice(
      0,
      MAX_PINNED_PLAYLISTS,
    ),
  });
}

function update(
  area: Area,
  change: (saved: Pins) => Pins,
): Promise<void> {
  return queued(async () => {
    const next = change(await read(area));
    await area.set({ [PINS_KEY]: next });
  });
}

export function readPins(area: Area): Promise<Pins> {
  return queued(() => read(area));
}

function keyOf(kind: PinKind): keyof Pins {
  return kind === 'video' ? 'videos' : 'playlists';
}

/** Pin to the top, or unpin when it is already pinned. */
export function togglePin(
  area: Area,
  kind: PinKind,
  id: string,
): Promise<void> {
  const key = keyOf(kind);
  return update(area, (saved) => ({
    ...saved,
    [key]: (
      saved[key].includes(id)
        ? saved[key].filter((item) => item !== id)
        : [id, ...saved[key]]
    ).slice(0, key === 'videos' ? MAX_PINNED_VIDEOS : MAX_PINNED_PLAYLISTS),
  }));
}

/** Drop a pin when its row is deleted. */
export function removePin(
  area: Area,
  kind: PinKind,
  id: string,
): Promise<void> {
  const key = keyOf(kind);
  return update(area, (saved) => ({
    ...saved,
    [key]: saved[key].filter((item) => item !== id),
  }));
}
