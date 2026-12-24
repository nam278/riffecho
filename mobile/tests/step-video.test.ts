/**
 * The bar under the video (mobile spec §6.3, owner 2026-12-24): what it says,
 * and the previous and next video of the list or the queue. A list is read
 * only when a step is asked for.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ListView } from '@/state/browse';
import {
  createAutoNextSession,
  findNext,
  rememberView,
} from '@/state/next-video';
import { findStep, videoBarOf } from '@/state/step-video';
import type { ListSource, VideoSource } from '@/state/video-source';

import { nextPageReply, playlistReply, videoId } from './playlist-fixture';

const nativeFetch = vi.hoisted(() => vi.fn());
vi.mock('@/platform/native-http', () => ({ nativeFetch }));
vi.mock('@/platform/storage', () => ({ mobileStorageArea: {} }));
vi.mock('@/platform/vi-translation', () => ({
  clearViTranslationCacheForVideo: async () => true,
}));

const LIST = 'PL' + 'p'.repeat(16);
const CHANNEL = 'UC' + 'c'.repeat(22);

let asked: string[];
let replies: Record<string, unknown>;

beforeEach(() => {
  asked = [];
  replies = {};
  nativeFetch.mockReset();
  nativeFetch.mockImplementation(async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    const key = String(body.continuation ?? body.browseId);
    asked.push(key);
    if (!(key in replies)) return new Response('{}', { status: 500 });
    return new Response(JSON.stringify(replies[key]), { status: 200 });
  });
});

const signal = () => new AbortController().signal;

function playlist(row: number | null, linkIndex: number | null = null) {
  return {
    kind: 'playlist',
    playlistId: LIST,
    title: 'Daily English',
    row,
    linkIndex,
  } satisfies ListSource;
}

const at = (name: string, source?: VideoSource) => ({
  videoId: videoId(name),
  source,
});

const video = (name: string) => ({
  videoId: videoId(name),
  title: `Video ${name}`,
  channel: '',
  durationText: '4:00',
  thumbnailUrl: '',
});

/** The playlist as a list view left it in the session. */
function session(names: string[], continuation: string | null = null) {
  const kept = createAutoNextSession();
  rememberView(kept, {
    kind: 'playlist',
    playlist: {
      playlistId: LIST,
      title: 'Daily English',
      channel: 'Lauren',
      videoCountText: '155 videos',
      thumbnailUrl: '',
    },
    status: 'ready',
    more: 'idle',
    continuation,
    videos: names.map(video),
  } as ListView);
  return kept;
}

describe('a list picked in again', () => {
  const view = (names: string[]) =>
    ({
      kind: 'playlist',
      playlist: {
        playlistId: LIST,
        title: 'Daily English',
        channel: 'Lauren',
        videoCountText: '155 videos',
        thumbnailUrl: '',
      },
      status: 'ready',
      more: 'idle',
      continuation: null,
      videos: names.map(video),
    }) as ListView;

  it('keeps the pages already read when the view has fewer', () => {
    const kept = session(['a', 'b', 'c']);

    rememberView(kept, view(['a', 'b']));

    expect([...kept.lists.values()][0]!.videos).toHaveLength(3);
  });

  it('takes a shorter view with a row the longer list lacks', () => {
    const kept = session(['a', 'b', 'c']);

    rememberView(kept, view(['d', 'a']));

    expect(
      [...kept.lists.values()][0]!.videos.map((item) => item.videoId),
    ).toEqual(['d', 'a'].map(videoId));
  });

  it('takes a view with as many or more', () => {
    const kept = session(['a', 'b']);

    rememberView(kept, view(['b', 'a', 'd']));

    expect(
      [...kept.lists.values()][0]!.videos.map((item) => item.videoId),
    ).toEqual(['b', 'a', 'd'].map(videoId));
  });
});

describe('what the bar says', () => {
  it('names the playlist and the place in it', () => {
    const bar = videoBarOf(
      session(['a', 'b', 'c']),
      at('b', playlist(2)),
      [],
      null,
    );

    expect(bar).toEqual({
      kind: 'playlist',
      name: 'Daily English',
      place: 'Video 2/155',
      previous: true,
      next: true,
    });
  });

  it('takes the count of the saved playlist before the list is read', () => {
    const bar = videoBarOf(
      createAutoNextSession(),
      at('b', playlist(2)),
      [],
      155,
    );

    expect(bar).toMatchObject({ place: 'Video 2/155', previous: true });
  });

  it('leaves out a place it does not know', () => {
    const bar = videoBarOf(
      createAutoNextSession(),
      at('b', { ...playlist(null), title: null }),
      [],
      155,
    );

    expect(bar).toEqual({
      kind: 'playlist',
      name: 'Playlist YouTube',
      place: '',
      previous: true,
      next: true,
    });
  });

  it('has nothing before the first video and after the last', () => {
    expect(
      videoBarOf(createAutoNextSession(), at('a', playlist(1)), [], null),
    ).toMatchObject({ previous: false, next: true });
    expect(
      videoBarOf(session(['a', 'b']), at('a', playlist(1)), [], null),
    ).toMatchObject({ previous: false, next: true });
    expect(
      videoBarOf(session(['a', 'b']), at('b', playlist(2)), [], null),
    ).toMatchObject({ previous: true, next: false });
    // Not the end while there are pages to read.
    expect(
      videoBarOf(session(['a', 'b'], 'more'), at('b', playlist(2)), [], null),
    ).toMatchObject({ next: true });
    // The queue is a next video.
    expect(
      videoBarOf(session(['a', 'b']), at('b', playlist(2)), [video('q')], null),
    ).toMatchObject({ next: true });
  });

  it("is a channel's videos for a video from its list", () => {
    const bar = videoBarOf(
      createAutoNextSession(),
      at('b', { kind: 'channel', channelId: CHANNEL, name: 'Lauren', row: 2 }),
      [],
      null,
    );

    expect(bar).toEqual({
      kind: 'channel',
      name: 'Lauren',
      place: 'Video của kênh',
      previous: true,
      next: true,
    });
  });

  it('is the queue for a lone video with one, and nothing without', () => {
    const kept = createAutoNextSession();

    expect(videoBarOf(kept, at('a'), [], null)).toBeNull();
    expect(videoBarOf(kept, at('a'), [video('q'), video('r')], null)).toEqual({
      kind: 'queue',
      name: 'Hàng chờ',
      place: '2 video',
      previous: false,
      next: true,
    });
  });

  it('goes back to where the queue began from a queued video', () => {
    const queued: VideoSource = {
      kind: 'queue',
      after: { videoId: videoId('a'), source: playlist(1) },
    };

    expect(
      videoBarOf(createAutoNextSession(), at('q', queued), [], null),
    ).toEqual({
      kind: 'queue',
      name: 'Hàng chờ',
      place: 'Video cuối trong hàng chờ',
      previous: true,
      next: true,
    });
    // Queued from Home, with nothing before it and nothing left.
    expect(
      videoBarOf(createAutoNextSession(), at('q', { kind: 'queue' }), [], null),
    ).toBeNull();
  });
});

describe('a step along the list', () => {
  it('takes the very next video, watched or not', async () => {
    const kept = session(['a', 'b', 'c']);
    kept.done.add(videoId('b'));

    const next = await findStep(kept, at('a', playlist(1)), 'next', signal());

    expect(next?.video.videoId).toBe(videoId('b'));
    expect(next?.source).toEqual({ ...playlist(2) });
    expect(next?.playlist).toMatchObject({ playlistId: LIST, position: 2 });
    expect(asked).toEqual([]);
  });

  it('takes the one before', async () => {
    const before = await findStep(
      session(['a', 'b', 'c']),
      at('b', playlist(2)),
      'previous',
      signal(),
    );

    expect(before?.video.videoId).toBe(videoId('a'));
    expect(before?.source).toEqual(playlist(1));
  });

  it('reads the list, and further pages, when they are needed', async () => {
    replies[`VL${LIST}`] = playlistReply(['a', 'b'], { next: 'page2' });
    replies['page2'] = nextPageReply(['c', 'd']);

    const next = await findStep(
      createAutoNextSession(),
      at('b', playlist(null)),
      'next',
      signal(),
    );

    expect(next?.video.videoId).toBe(videoId('c'));
    expect(asked).toEqual([`VL${LIST}`, 'page2']);
  });

  it('finds nothing past either end', async () => {
    const kept = session(['a', 'b']);

    expect(
      await findStep(kept, at('b', playlist(2)), 'next', signal()),
    ).toBeNull();
    expect(
      await findStep(kept, at('a', playlist(1)), 'previous', signal()),
    ).toBeNull();
  });

  it('passes over a video that was refused', async () => {
    const kept = session(['a', 'b', 'c']);
    kept.refused.add(videoId('b'));

    const next = await findStep(kept, at('a', playlist(1)), 'next', signal());

    expect(next?.video.videoId).toBe(videoId('c'));
  });

  it('steps from the place of a video the list no longer has', async () => {
    const kept = session(['a', 'b', 'c']);
    const gone = at('x', playlist(2));

    expect((await findStep(kept, gone, 'next', signal()))?.video.videoId).toBe(
      videoId('b'),
    );
    expect(
      (await findStep(kept, gone, 'previous', signal()))?.video.videoId,
    ).toBe(videoId('a'));
  });

  it('says so when the list cannot be read', async () => {
    await expect(
      findStep(createAutoNextSession(), at('b', playlist(2)), 'next', signal()),
    ).rejects.toThrow();
  });
});

describe('a step with a queue', () => {
  function queued(...names: string[]) {
    const kept = session(['a', 'b', 'c']);
    for (const name of names) kept.queue.toggle(video(name));
    return kept;
  }

  it('plays the head of the queue next', async () => {
    const next = await findStep(
      queued('q', 'r'),
      at('b', playlist(2)),
      'next',
      signal(),
    );

    expect(next?.video.videoId).toBe(videoId('q'));
    expect(next?.source).toEqual({
      kind: 'queue',
      after: { videoId: videoId('b'), source: playlist(2) },
    });
  });

  it('goes on after the video the queue started after', async () => {
    const source: VideoSource = {
      kind: 'queue',
      after: { videoId: videoId('b'), source: playlist(2) },
    };

    const next = await findStep(queued(), at('q', source), 'next', signal());

    expect(next?.video.videoId).toBe(videoId('c'));
  });

  it('goes back to that video from a queued one', async () => {
    const source: VideoSource = {
      kind: 'queue',
      after: { videoId: videoId('b'), source: playlist(2) },
    };

    const before = await findStep(
      queued('r'),
      at('q', source),
      'previous',
      signal(),
    );

    expect(before?.video.videoId).toBe(videoId('b'));
    expect(before?.source).toEqual(playlist(2));
    expect(before?.playlist).toMatchObject({ position: 2 });
  });

  it('keeps a queue begun on Home without a video to go back to', async () => {
    const next = await findStep(
      queued('r'),
      at('q', { kind: 'queue' }),
      'next',
      signal(),
    );

    expect(next?.source).toEqual({ kind: 'queue' });
  });
});

describe('a list longer than one read goes', () => {
  /** `count` pages after the first, one video each. */
  function pages(count: number) {
    replies[`VL${LIST}`] = playlistReply(['v0'], { next: 'p1' });
    for (let i = 1; i <= count; i += 1) {
      replies[`p${i}`] = nextPageReply(
        [`v${i}`],
        i < count ? `p${i + 1}` : undefined,
      );
    }
  }

  it('is a failure, not the end, and reads on when tried again', async () => {
    pages(14);
    const kept = createAutoNextSession();
    const step = () =>
      findStep(kept, at('v12', playlist(13)), 'next', signal());

    await expect(step()).rejects.toThrow();

    expect((await step())?.video.videoId).toBe(videoId('v13'));
  });

  it('does not tell auto-next that the playlist ended', async () => {
    pages(14);

    const step = await findNext(
      createAutoNextSession(),
      at('v12', playlist(13)),
      signal(),
    );

    expect(step).toEqual({ stop: 'failed' });
  });
});
