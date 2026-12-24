/**
 * Playlists in Gần đây and Tiếp tục học (mobile spec §6.2, #253): one row per
 * playlist, a video opened by itself on its own row, and resume.
 */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({
  /** Videos whose captions can be asked for; null = offline. */
  online: true,
  /** The browse reply for the first page and for each next-page token. */
  playlist: null as unknown,
  pages: {} as Record<string, unknown>,
  captions: true,
  asked: [] as string[],
  stalled: '',
}));

vi.mock('capacitor-secure-storage-plugin', () => ({
  SecureStoragePlugin: {
    get: async () => ({ value: null }),
    set: async ({ value }: { value: string }) => ({ value }),
    remove: async () => undefined,
    keys: async () => ({ value: [] }),
  },
}));

vi.mock('@/platform/native-http', () => ({
  nativeFetch: async (input: unknown, init?: { body?: unknown }) => {
    const url = String(input);
    if (!net.online) throw new TypeError('offline');
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.includes('/youtubei/v1/browse')) {
      net.asked.push(body.continuation ?? 'list');
      // A reply that never comes.
      if (net.stalled === (body.continuation ?? 'list')) {
        return new Promise<Response>(() => undefined);
      }
      const reply = body.continuation
        ? net.pages[body.continuation]
        : net.playlist;
      if (!reply) return new Response('nope', { status: 500 });
      return new Response(JSON.stringify(reply));
    }
    if (url.includes('/youtubei/')) {
      net.asked.push(`captions ${body.videoId}`);
      return new Response(
        JSON.stringify({
          playabilityStatus: { status: 'OK' },
          videoDetails: {
            title: `Video ${String(body.videoId).replace(/_+$/, '')}`,
            author: 'A channel',
            lengthSeconds: '600',
          },
          captions: {
            playerCaptionsTracklistRenderer: {
              captionTracks: net.captions
                ? [
                    {
                      baseUrl:
                        'https://www.youtube.com/api/timedtext?v=x&lang=en',
                      languageCode: 'en',
                      vssId: '.en',
                    },
                  ]
                : [],
            },
          },
        }),
      );
    }
    return new Response(
      '<timedtext format="3"><body>' +
        '<p t="0" d="4000">The first sentence here.</p>' +
        '<p t="5000" d="4000">And then a second one.</p>' +
        '</body></timedtext>',
      { headers: { 'content-type': 'text/xml' } },
    );
  },
}));

import {
  clearAllData,
  listRecents,
  prepareRecentOpen,
  prepareUrlOpen,
  removeRecentPlaylist,
  removeVideo,
  resolveResume,
  saveActiveSegment,
} from '@/state/library';
import { playlistOpen } from '@/state/browse';
import {
  PLAYLISTS_KEY,
  readPlaylists,
  recordPlaylistOpen,
  type PlaylistOpen,
} from '@/state/playlist-recents';
import { reloadPlaylist, resumePlaylist } from '@/state/playlist-resume';
import {
  createIndexedDbArea,
  createMobileStorage,
  mobileStorageArea,
} from '@/platform/storage';

import {
  nextPageReply,
  playlistReply,
  refusedReply,
  videoId,
} from './playlist-fixture';

const LIST = 'PL_daily_english';
let storage: ReturnType<typeof createMobileStorage>;
let now = 1_000;

const url = (name: string) =>
  `https://www.youtube.com/watch?v=${videoId(name)}`;

const from = (patch: Partial<PlaylistOpen> = {}): PlaylistOpen => ({
  playlistId: LIST,
  title: 'Daily English',
  channel: 'Lauren',
  videoCount: 5,
  position: 1,
  ...patch,
});

/** Open a video, a second later than the last thing that happened. */
async function open(name: string, playlist?: PlaylistOpen) {
  now += 1_000;
  vi.setSystemTime(now);
  return prepareUrlOpen(storage, url(name), undefined, undefined, playlist);
}

/** One line per row, newest first. */
async function rows() {
  return (await listRecents(storage)).map((item) =>
    item.playlist
      ? `${item.playlist.playlistId} @ ${item.videoId.replace(/_+$/, '')}`
      : item.videoId.replace(/_+$/, ''),
  );
}

const playlistRow = async (id = LIST) =>
  (await listRecents(storage)).find(
    (item) => item.playlist?.playlistId === id,
  );

async function resume() {
  now += 1_000;
  vi.setSystemTime(now);
  const row = await playlistRow();
  return resumePlaylist(storage, row!.playlist!);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  await clearAllData(mobileStorageArea);
  storage = createMobileStorage(
    createIndexedDbArea(`riffecho-test-${crypto.randomUUID()}`),
  );
  net.online = true;
  net.captions = true;
  net.playlist = playlistReply(['one', 'two', 'three', 'four', 'five']);
  net.pages = {};
  net.asked = [];
  net.stalled = '';
});

afterEach(() => {
  vi.useRealTimers();
});

describe('recents of a playlist', () => {
  it('is one row for all its videos, at the last one opened', async () => {
    await open('one', from({ position: 1 }));
    await open('two', from({ position: 2 }));

    expect(await rows()).toEqual([`${LIST} @ two`]);
    expect((await playlistRow())?.playlist).toMatchObject({
      title: 'Daily English',
      channel: 'Lauren',
      videoCount: 5,
      videoTitle: 'Video two',
      position: 2,
    });
  });

  it('keeps no list of videos', async () => {
    await open('one', from());

    const items = await mobileStorageArea.get(PLAYLISTS_KEY);
    expect(JSON.stringify(items)).not.toContain(videoId('two'));
  });

  it('stands beside the row of the same video opened by itself', async () => {
    await open('one');
    await saveActiveSegment(storage, videoId('one'), 'seg_5000');
    await open('two');
    await open('one', from());

    // The video row keeps the place its own open gave it.
    expect(await rows()).toEqual([`${LIST} @ one`, 'two', 'one']);
    const [playlist, , video] = await listRecents(storage);
    expect([playlist!.currentSegmentIndex, video!.currentSegmentIndex]).toEqual(
      [1, 1],
    );
  });

  it('gives a video its own row once it is opened by itself', async () => {
    await open('one', from());
    expect(await rows()).toEqual([`${LIST} @ one`]);

    await open('one');

    expect(await rows()).toEqual(['one', `${LIST} @ one`]);
  });

  it('counts a tap on the video row as opening it by itself', async () => {
    await open('one');
    await open('one', from());
    now += 1_000;
    vi.setSystemTime(now);

    await prepareRecentOpen(storage, videoId('one'));

    expect(await rows()).toEqual(['one', `${LIST} @ one`]);
  });

  it('continues with whichever kind was opened last', async () => {
    await open('one');
    await open('two', from({ position: 2 }));
    expect(await resolveResume(storage)).toMatchObject({
      videoId: videoId('two'),
    });

    await open('three');

    expect(await resolveResume(storage)).toMatchObject({
      videoId: videoId('three'),
    });
    expect((await rows())[0]).toBe('three');
  });

  it('covers a video without captions too', async () => {
    net.captions = false;

    await open('one', from());

    expect(await rows()).toEqual([`${LIST} @ one`]);
  });

  it('keeps what a bare link does not say, but not a stale place', async () => {
    const bare = { title: '', channel: '', videoCount: null, position: null };
    await open('one', from({ position: 3 }));

    await open('one', from(bare));
    expect((await playlistRow())?.playlist).toMatchObject({
      title: 'Daily English',
      channel: 'Lauren',
      videoCount: 5,
      position: 3,
    });

    await open('two', from(bare));
    expect((await playlistRow())?.playlist).toMatchObject({
      title: 'Daily English',
      position: null,
    });
  });

  it('holds ten playlists, the oldest going first', async () => {
    for (let i = 0; i < 11; i += 1) {
      await open('one', from({ playlistId: `PL_list_number_${i}` }));
    }

    const kept = await rows();
    expect(kept).toHaveLength(10);
    expect(kept[0]).toBe('PL_list_number_10 @ one');
    expect(kept).not.toContain('PL_list_number_0 @ one');
  });

  it('drops a broken entry alone', async () => {
    await open('one', from());
    const stored = (await mobileStorageArea.get(PLAYLISTS_KEY))[
      PLAYLISTS_KEY
    ] as { playlists: unknown[]; videos: unknown[] };
    await mobileStorageArea.set({
      [PLAYLISTS_KEY]: {
        playlists: [{ playlistId: 'WL' }, null, ...stored.playlists],
        videos: [7, ...stored.videos],
      },
    });

    expect(await rows()).toEqual([`${LIST} @ one`]);
  });

  it('is deleted without touching the videos learned in it', async () => {
    await open('one', from());
    await saveActiveSegment(storage, videoId('one'), 'seg_5000');

    await removeRecentPlaylist(LIST);

    expect(await rows()).toEqual([]);
    expect(await storage.getVideo(videoId('one'))).not.toBeNull();
    expect(await storage.getProgress(videoId('one'))).toMatchObject({
      activeSegmentId: 'seg_5000',
    });
  });

  it('stays when its current video is deleted', async () => {
    await open('one');
    await open('one', from());

    await removeVideo(storage, videoId('one'));

    expect(await rows()).toEqual([`${LIST} @ one`]);
    expect(await playlistRow()).toMatchObject({
      unsaved: true,
      title: 'Video one',
    });
  });

  it('goes with Xoá toàn bộ dữ liệu', async () => {
    await open('one', from());

    await clearAllData(mobileStorageArea);

    expect(await mobileStorageArea.get(PLAYLISTS_KEY)).toEqual({});
  });
});

describe('going back to a playlist', () => {
  it('opens the current video at its new place', async () => {
    await open('two', from({ position: 2 }));
    net.playlist = playlistReply(['new', 'one', 'two', 'three'], {
      title: 'Daily English 2',
    });
    net.asked = [];

    const result = await resume();

    expect(result).toMatchObject({
      ok: true,
      videoId: videoId('two'),
      mode: 'watch',
      notice: null,
      source: {
        kind: 'playlist',
        playlistId: LIST,
        title: 'Daily English 2',
        row: 3,
      },
    });
    // The stored sentences are opened: no captions asked for.
    expect(net.asked).toEqual(['list']);
    expect((await playlistRow())?.playlist).toMatchObject({
      position: 3,
      videoCount: 4,
    });
    expect(await rows()).toEqual([`${LIST} @ two`]);
  });

  it('opens the next one when the current video is gone', async () => {
    await open('two', from({ position: 2 }));
    net.playlist = playlistReply(['one', 'three', 'four']);

    const result = await resume();

    expect(result).toMatchObject({
      ok: true,
      videoId: videoId('three'),
      notice: null,
      source: { row: 2 },
    });
    expect(await rows()).toEqual([`${LIST} @ three`]);
  });

  it('opens the new first one when the first video is gone', async () => {
    await open('one', from({ position: 1 }));
    net.playlist = playlistReply(['two', 'three']);

    expect(await resume()).toMatchObject({
      videoId: videoId('two'),
      source: { row: 1 },
    });
    expect(await rows()).toEqual([`${LIST} @ two`]);
  });

  it('opens the last one when the video gone was last', async () => {
    await open('five', from({ position: 5 }));
    net.playlist = playlistReply(['one', 'two']);

    expect(await resume()).toMatchObject({ videoId: videoId('two') });
  });

  it('looks on the next page before calling a video gone', async () => {
    await open('far', from({ position: 3 }));
    net.playlist = playlistReply(['one', 'two'], { next: 'p2' });
    net.pages = { p2: nextPageReply(['three', 'far']) };

    expect(await resume()).toMatchObject({
      videoId: videoId('far'),
      source: { row: 4 },
    });
  });

  it('opens the stored video and says so when the list fails', async () => {
    await open('two', from({ position: 2 }));
    net.playlist = null;

    expect(await resume()).toMatchObject({
      ok: true,
      videoId: videoId('two'),
      notice: 'failed',
      // The list was not read, so no row of it is known.
      source: { playlistId: LIST, title: 'Daily English', row: null },
    });
    expect((await playlistRow())?.playlist).toMatchObject({ position: 2 });
  });

  it('says a private or removed playlist is that', async () => {
    await open('two', from({ position: 2 }));
    net.playlist = refusedReply;

    expect(await resume()).toMatchObject({
      videoId: videoId('two'),
      notice: 'missing',
    });
  });

  it('says a list with nothing to play is empty', async () => {
    await open('two', from({ position: 2 }));
    net.playlist = playlistReply([]);

    expect(await resume()).toMatchObject({
      videoId: videoId('two'),
      notice: 'empty',
    });
  });

  it('asks for captions again when the video was deleted', async () => {
    await open('two', from({ position: 2 }));
    await removeVideo(storage, videoId('two'));
    net.asked = [];

    expect(await resume()).toMatchObject({ ok: true, videoId: videoId('two') });
    expect(net.asked).toContain(`captions ${videoId('two')}`);
    expect(await rows()).toEqual([`${LIST} @ two`]);
  });

  it('opens nothing when offline with the video deleted', async () => {
    await open('two', from({ position: 2 }));
    await removeVideo(storage, videoId('two'));
    net.online = false;

    expect(await resume()).toEqual({ ok: false, reason: 'fetch-failed' });
    expect(await rows()).toEqual([`${LIST} @ two`]);
  });
});

describe('asking for the list again', () => {
  it('takes in what it says', async () => {
    await open('two', from({ position: null, title: '', videoCount: null }));
    net.playlist = playlistReply(['one', 'two']);

    expect(await reloadPlaylist(LIST, videoId('two'))).toEqual({
      notice: null,
      title: 'Daily English',
      row: 2,
    });

    expect((await playlistRow())?.playlist).toMatchObject({
      title: 'Daily English',
      videoCount: 2,
      position: 2,
    });
  });

  it('reports a failure, and never brings back a deleted row', async () => {
    await open('two', from());
    net.playlist = null;
    expect(await reloadPlaylist(LIST, videoId('two'))).toEqual({
      notice: 'failed',
    });

    await removeRecentPlaylist(LIST);
    net.playlist = playlistReply(['two']);
    await reloadPlaylist(LIST, videoId('two'));

    expect(await rows()).toEqual([]);
  });
});

describe('an open that is left before it lands', () => {
  it('records no row, though its sentences are already kept', async () => {
    await open('one');
    const left = new AbortController();
    const load = prepareUrlOpen(
      storage,
      `https://youtu.be/${videoId('one')}`,
      left.signal,
      undefined,
      from(),
    );
    left.abort();

    expect(await load).toEqual({ ok: false, reason: 'fetch-failed' });
    expect(await playlistRow()).toBeUndefined();
  });
});

describe('a playlist that takes too long', () => {
  /** Resume while the clock runs, and say how long it took. */
  async function timed() {
    const row = (await playlistRow())!.playlist!;
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const from = Date.now();
    let done: { result: unknown; after: number } | null = null;
    void resumePlaylist(storage, row).then((result) => {
      done = { result, after: Date.now() - from };
    });
    for (let step = 0; step < 300 && done === null; step += 1) {
      await vi.advanceTimersByTimeAsync(100);
      // IndexedDB answers on its own turn.
      await new Promise((resolve) => setImmediate(resolve));
    }
    return done as { result: unknown; after: number } | null;
  }

  it.each([
    ['the first page', 'list', 'two'],
    ['a later page', 'p2', 'four'],
  ])('opens the stored video after a few seconds: %s', async (_n, stall, on) => {
    net.playlist = playlistReply(['one', 'two'], { next: 'p2' });
    net.pages = { p2: nextPageReply(['three', 'four']) };
    await open(on, from());
    net.stalled = stall;

    const done = await timed();

    expect(done?.result).toMatchObject({
      ok: true,
      videoId: videoId(on),
      notice: 'failed',
    });
    expect(done?.after).toBeLessThanOrEqual(7_000);
  });
});

describe('what is kept beside the videos', () => {
  it('marks as many videos as the app can keep', async () => {
    // 200 stored and 20 without sentences: a lost mark would give a video
    // studied only in a playlist a row of its own.
    for (let n = 0; n < 220; n += 1) {
      await recordPlaylistOpen(
        mobileStorageArea,
        from(),
        {
          videoId: String(n).padStart(11, '0'),
          title: `Video ${n}`,
          thumbnailUrl: '',
        },
        { stored: false, openedAt: 0 },
        n,
      );
    }

    expect((await readPlaylists(mobileStorageArea)).videos).toHaveLength(220);
  });
});

describe('the playlist a row is opened from', () => {
  it('takes the place from the link when the row has none', () => {
    const source = {
      kind: 'playlist',
      playlistId: LIST,
      title: null,
      row: 0,
      linkIndex: 7,
    } as const;

    expect(playlistOpen(source)).toMatchObject({ position: 7 });
    expect(playlistOpen({ ...source, linkIndex: null })).toMatchObject({
      position: null,
    });
  });
});
