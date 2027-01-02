import { describe, expect, it } from 'vitest';

import type { StorageAreaLike } from '@riff/lib/storage';

import { PINS_KEY, readPins, removePin, togglePin } from '@/state/pins';

function memoryArea(): StorageAreaLike {
  const data = new Map<string, unknown>();
  return {
    get: async (keys) => {
      const wanted =
        keys === null || keys === undefined
          ? [...data.keys()]
          : [keys].flat().map(String);
      return Object.fromEntries(
        wanted.filter((key) => data.has(key)).map((key) => [key, data.get(key)]),
      );
    },
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) data.set(key, value);
    },
    remove: async (keys) => {
      for (const key of [keys].flat()) data.delete(key);
    },
    getBytesInUse: async () => 0,
  } as StorageAreaLike;
}

const PLAYLIST = 'PL_daily_english';

describe('Học-page pins', () => {
  it('pins videos and playlists and unpins them', async () => {
    const area = memoryArea();

    expect(await readPins(area)).toEqual({ videos: [], playlists: [] });

    await togglePin(area, 'video', 'aaaaaaaaaaa');
    await togglePin(area, 'playlist', PLAYLIST);
    await togglePin(area, 'video', 'bbbbbbbbbbb');

    expect(await readPins(area)).toEqual({
      videos: ['bbbbbbbbbbb', 'aaaaaaaaaaa'],
      playlists: [PLAYLIST],
    });

    await togglePin(area, 'video', 'aaaaaaaaaaa');
    expect(await readPins(area)).toEqual({
      videos: ['bbbbbbbbbbb'],
      playlists: [PLAYLIST],
    });

    await removePin(area, 'playlist', PLAYLIST);
    expect(await readPins(area)).toEqual({
      videos: ['bbbbbbbbbbb'],
      playlists: [],
    });
  });

  it('drops malformed stored pins without failing', async () => {
    const area = memoryArea();
    await area.set({
      [PINS_KEY]: {
        videos: ['aaaaaaaaaaa', 'bad\nid', 42],
        playlists: [PLAYLIST, 'https://youtube.com'],
      },
    });

    expect(await readPins(area)).toEqual({
      videos: ['aaaaaaaaaaa'],
      playlists: [PLAYLIST],
    });
  });
});
