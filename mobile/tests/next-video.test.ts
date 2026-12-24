/**
 * What plays after a video (mobile spec §6.3, auto-next): the row after it in
 * the open playlist, else in its channel. Lists and replies are session memory
 * only; a request is made only for what the answer needs.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetChannels, rememberChannel } from '@/state/channel-ids';
import {
  createAutoNextSession,
  findNext,
  isVideoEnd,
  pickNext,
  rememberView,
  type NextStep,
} from '@/state/next-video';
import type { ListView } from '@/state/browse';
import type { ListSource, VideoSource } from '@/state/video-source';

import { nextPageReply, playlistReply, videoId } from './playlist-fixture';

const nativeFetch = vi.hoisted(() => vi.fn());
vi.mock('@/platform/native-http', () => ({ nativeFetch }));
vi.mock('@/platform/storage', () => ({ mobileStorageArea: {} }));
vi.mock('@/platform/vi-translation', () => ({
  clearViTranslationCacheForVideo: async () => true,
}));

const CHANNEL = 'UC' + 'c'.repeat(22);
const LIST = 'PL' + 'p'.repeat(16);

type Sent = { endpoint: string; body: Record<string, unknown> };
let sent: Sent[];
let replies: Record<string, unknown>;

/** A channel's "Videos" tab. */
function channelReply(names: string[], next?: string) {
  return {
    contents: {
      richGridRenderer: {
        contents: [
          ...names.map((name) => ({
            richItemRenderer: {
              content: {
                videoRenderer: {
                  videoId: videoId(name),
                  title: { simpleText: `Video ${name}` },
                  lengthText: { simpleText: '5:00' },
                },
              },
            },
          })),
          ...(next === undefined
            ? []
            : [
                {
                  continuationItemRenderer: {
                    continuationEndpoint: {
                      continuationCommand: { token: next },
                    },
                  },
                },
              ]),
        ],
      },
    },
    metadata: {
      channelMetadataRenderer: { title: 'Lauren', externalId: CHANNEL },
    },
  };
}

beforeEach(() => {
  forgetChannels();
  sent = [];
  replies = {};
  nativeFetch.mockReset();
  nativeFetch.mockImplementation(async (url: unknown, init?: RequestInit) => {
    const endpoint = /v1\/([a-z_/]+)/.exec(String(url))?.[1] ?? '';
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<
      string,
      unknown
    >;
    sent.push({ endpoint, body });
    const key = String(body.continuation ?? body.browseId ?? body.videoId);
    if (!(key in replies)) return new Response('{}', { status: 500 });
    return new Response(JSON.stringify(replies[key]), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
});

const signal = () => new AbortController().signal;
const asked = () =>
  sent.map(
    ({ endpoint, body }) =>
      `${endpoint} ${String(body.continuation ?? body.browseId ?? body.videoId)}`,
  );

function channelSource(row: number): ListSource {
  return { kind: 'channel', channelId: CHANNEL, name: 'Lauren', row };
}

const playlistSource: VideoSource = {
  kind: 'playlist',
  playlistId: LIST,
  title: null,
  row: null,
  linkIndex: null,
};

function idOf(step: NextStep): string {
  return 'next' in step ? step.next.video.videoId : step.stop;
}

function view(names: string[], continuation: string | null = null): ListView {
  return {
    kind: 'channel',
    channel: {
      channelId: CHANNEL,
      name: 'Lauren',
      handle: '',
      subscribersText: '',
      avatarUrl: '',
    },
    status: 'ready',
    more: 'idle',
    continuation,
    videos: names.map((name) => ({
      videoId: videoId(name),
      title: `Video ${name}`,
      channel: '',
      thumbnailUrl: '',
    })),
  };
}

describe('pickNext', () => {
  const rows = ['a', 'b', 'c'].map((name) => ({ videoId: name }));

  it('takes the row after the current one, past those done', () => {
    expect(pickNext(rows, 'a', new Set())).toBe(1);
    expect(pickNext(rows, 'a', new Set(['b']))).toBe(2);
  });

  it('takes the first one not done when the current one is not listed', () => {
    expect(pickNext(rows, 'z', new Set(['a']))).toBe(1);
  });

  it('goes on from the place the current one had when it is gone', () => {
    expect(pickNext(rows, 'z', new Set(), 2)).toBe(1);
    expect(pickNext(rows, 'z', new Set(['b']), 2)).toBe(2);
    expect(pickNext(rows, 'z', new Set(), 4)).toBe(-1);
    // A current video that is listed is where the list goes on from.
    expect(pickNext(rows, 'a', new Set(), 3)).toBe(1);
  });

  it('never goes back up the list, and never to the current video', () => {
    expect(pickNext(rows, 'c', new Set())).toBe(-1);
    expect(pickNext(rows, 'b', new Set(['c']))).toBe(-1);
    expect(pickNext([{ videoId: 'z' }], 'z', new Set())).toBe(-1);
  });
});

describe('isVideoEnd', () => {
  const end = {
    state: 0,
    played: true,
    storedMs: 300_000,
    reportedMs: 300_200,
    timeMs: 300_000,
  };

  it('is the end of the video itself', () => {
    expect(isVideoEnd(end)).toBe(true);
  });

  it.each([
    ['a pause near the end', { state: 2 }],
    ['a video not seen playing, such as a late event of the last one', { played: false }],
    ["an ad's end", { reportedMs: 15_000, timeMs: 15_000 }],
    ['an unknown length, which an ad could not be told from', { storedMs: 0 }],
    ['no reported length', { reportedMs: 0 }],
    ['an ended state in the middle', { timeMs: 100_000 }],
  ])('is not %s', (_name, change) => {
    expect(isVideoEnd({ ...end, ...change })).toBe(false);
  });
});

describe('the next video of a channel', () => {
  it('is the next row of the list it was picked in, with no request', async () => {
    const session = createAutoNextSession();
    rememberView(session, view(['one', 'two', 'three']));

    const step = await findNext(
      session,
      { videoId: videoId('one'), source: channelSource(1) },
      signal(),
    );

    expect(step).toMatchObject({
      next: {
        video: { videoId: videoId('two') },
        source: { kind: 'channel', channelId: CHANNEL, name: 'Lauren', row: 2 },
        row: { videoId: videoId('two'), channel: 'Lauren' },
      },
    });
    expect(asked()).toEqual([]);
  });

  it('loads the next page of that list at its last loaded row', async () => {
    const session = createAutoNextSession();
    rememberView(session, view(['one'], 'page-2'));
    replies['page-2'] = nextPageReply(['two']);

    const step = await findNext(
      session,
      { videoId: videoId('one'), source: channelSource(1) },
      signal(),
    );

    expect(idOf(step)).toBe(videoId('two'));
    expect(asked()).toEqual(['browse page-2']);
  });

  it('asks for the channel once for a video opened from a search', async () => {
    const session = createAutoNextSession();
    rememberChannel(videoId('two'), CHANNEL);
    replies[CHANNEL] = channelReply(['one', 'two', 'three', 'four']);

    const first = await findNext(session, { videoId: videoId('two') }, signal());
    const second = await findNext(
      session,
      { videoId: videoId('three'), source: channelSource(3) },
      signal(),
    );

    expect([idOf(first), idOf(second)]).toEqual([
      videoId('three'),
      videoId('four'),
    ]);
    expect(asked()).toEqual([`browse ${CHANNEL}`]);
  });

  it('takes the newest one not yet played when the video is not listed', async () => {
    const session = createAutoNextSession();
    session.done.add(videoId('one'));
    rememberChannel(videoId('old'), CHANNEL);
    replies[CHANNEL] = channelReply(['one', 'two'], 'page-2');

    const step = await findNext(session, { videoId: videoId('old') }, signal());

    expect(idOf(step)).toBe(videoId('two'));
    // The video is not looked for further down.
    expect(asked()).toEqual([`browse ${CHANNEL}`]);
  });

  it('asks which channel a video is from when nothing has said it', async () => {
    const session = createAutoNextSession();
    replies[videoId('one')] = { videoDetails: { channelId: CHANNEL } };
    replies[CHANNEL] = channelReply(['one', 'two']);

    const step = await findNext(session, { videoId: videoId('one') }, signal());

    expect(idOf(step)).toBe(videoId('two'));
    expect(asked()).toEqual([`player ${videoId('one')}`, `browse ${CHANNEL}`]);
  });

  it('stops without a channel id, and never goes by the name', async () => {
    replies[videoId('one')] = { videoDetails: { author: 'Lauren' } };

    const step = await findNext(
      createAutoNextSession(),
      { videoId: videoId('one') },
      signal(),
    );

    expect(step).toEqual({ stop: 'no-channel' });
    expect(asked()).toEqual([`player ${videoId('one')}`]);
  });

  it('stops when the channel has nothing left', async () => {
    const session = createAutoNextSession();
    rememberView(session, view(['one', 'two']));

    const step = await findNext(
      session,
      { videoId: videoId('two'), source: channelSource(2) },
      signal(),
    );

    expect(step).toEqual({ stop: 'channel-end' });
  });

  it('says a failed list request failed, and asks again next time', async () => {
    const session = createAutoNextSession();
    rememberChannel(videoId('one'), CHANNEL);

    const failed = await findNext(session, { videoId: videoId('one') }, signal());
    replies[CHANNEL] = channelReply(['one', 'two']);
    const again = await findNext(session, { videoId: videoId('one') }, signal());

    expect([idOf(failed), idOf(again)]).toEqual(['failed', videoId('two')]);
  });
});

describe('the next video of a playlist', () => {
  it('reads pages until the current video, then takes the one after', async () => {
    replies[`VL${LIST}`] = playlistReply(['one'], {
      next: 'page-2',
      title: 'Daily English',
      channel: 'Lauren',
      count: '4 videos',
    });
    replies['page-2'] = nextPageReply(['two', 'three']);

    const step = await findNext(
      createAutoNextSession(),
      { videoId: videoId('two'), source: playlistSource },
      signal(),
    );

    expect(step).toMatchObject({
      next: {
        video: { videoId: videoId('three') },
        source: {
          kind: 'playlist',
          playlistId: LIST,
          title: 'Daily English',
          row: 3,
          linkIndex: null,
        },
        playlist: {
          playlistId: LIST,
          title: 'Daily English',
          channel: 'Lauren',
          videoCount: 4,
          position: 3,
        },
      },
    });
    expect(asked()).toEqual([`browse VL${LIST}`, 'browse page-2']);
  });

  it.each([
    ['its row', { row: 3 }, 'c'],
    ['the place a pasted link named', { linkIndex: 2 }, 'b'],
    ['its row over the link', { row: 3, linkIndex: 2 }, 'c'],
  ])(
    'goes on from %s when the current video is not in the list',
    async (_name, place, next) => {
      replies[`VL${LIST}`] = playlistReply(['a', 'b', 'c', 'd']);

      const step = await findNext(
        createAutoNextSession(),
        { videoId: videoId('gone'), source: { ...playlistSource, ...place } },
        signal(),
      );

      expect(idOf(step)).toBe(videoId(next));
    },
  );

  it('has ended when the place of a gone video is past its end', async () => {
    replies[`VL${LIST}`] = playlistReply(['a', 'b']);

    const step = await findNext(
      createAutoNextSession(),
      { videoId: videoId('gone'), source: { ...playlistSource, row: 3 } },
      signal(),
    );

    expect(step).toEqual({ stop: 'playlist-end' });
  });

  it('stops at its end and never goes on to a channel', async () => {
    rememberChannel(videoId('two'), CHANNEL);
    replies[`VL${LIST}`] = playlistReply(['one', 'two']);

    const step = await findNext(
      createAutoNextSession(),
      { videoId: videoId('two'), source: playlistSource },
      signal(),
    );

    expect(step).toEqual({ stop: 'playlist-end' });
    expect(asked()).toEqual([`browse VL${LIST}`]);
  });

  it('skips what was already played', async () => {
    const session = createAutoNextSession();
    session.done.add(videoId('two'));
    replies[`VL${LIST}`] = playlistReply(['one', 'two', 'three']);

    const step = await findNext(
      session,
      { videoId: videoId('one'), source: playlistSource },
      signal(),
    );

    expect(idOf(step)).toBe(videoId('three'));
  });

  it('says a private or removed playlist cannot be opened', async () => {
    replies[`VL${LIST}`] = {
      alerts: [{ alertRenderer: { type: 'ERROR' } }],
    };

    const step = await findNext(
      createAutoNextSession(),
      { videoId: videoId('one'), source: playlistSource },
      signal(),
    );

    expect(step).toEqual({ stop: 'gone' });
  });
});

describe('the queue comes first', () => {
  const queued = (name: string) => ({
    videoId: videoId(name),
    title: `Video ${name}`,
    channel: 'Cooks',
    durationText: '4:00',
    thumbnailUrl: '',
  });
  const onList = { videoId: videoId('two'), source: channelSource(2) };

  function listing(...names: string[]) {
    const session = createAutoNextSession();
    rememberView(session, view(['one', 'two', 'three', 'four']));
    for (const name of names) session.queue.toggle(queued(name));
    return session;
  }

  it('plays what was queued, remembering where the list was left', async () => {
    const step = await findNext(listing('soup'), onList, signal());

    expect(step).toEqual({
      next: {
        video: queued('soup'),
        row: {
          videoId: videoId('soup'),
          title: 'Video soup',
          channel: 'Cooks',
          durationMs: 240_000,
          thumbnailUrl: '',
        },
        source: { kind: 'queue', after: onList },
      },
    });
    expect(asked()).toEqual([]);
  });

  it('keeps that place from one queued video to the next', async () => {
    const session = listing('soup', 'bread');
    const first = await findNext(session, onList, signal());
    if (!('next' in first)) throw new Error('no next video');
    session.queue.remove(videoId('soup'));

    const second = await findNext(
      session,
      { videoId: videoId('soup'), source: first.next.source },
      signal(),
    );

    expect(second).toMatchObject({
      next: {
        video: { videoId: videoId('bread') },
        source: { kind: 'queue', after: onList },
      },
    });
  });

  it('goes back down the list after the last one, past what was played', async () => {
    const session = listing();
    session.done.add(videoId('soup'));
    session.done.add(videoId('three'));

    const step = await findNext(
      session,
      { videoId: videoId('soup'), source: { kind: 'queue', after: onList } },
      signal(),
    );

    expect(step).toMatchObject({
      next: {
        video: { videoId: videoId('four') },
        source: { kind: 'channel', row: 4 },
      },
    });
  });

  it('goes back to the channel of a video that was opened by itself', async () => {
    rememberChannel(videoId('two'), CHANNEL);

    const step = await findNext(
      listing(),
      {
        videoId: videoId('soup'),
        source: { kind: 'queue', after: { videoId: videoId('two') } },
      },
      signal(),
    );

    expect(idOf(step)).toBe(videoId('three'));
  });

  it('plays a queued video even if it was played before', async () => {
    const session = listing('one');
    session.done.add(videoId('one'));

    expect(idOf(await findNext(session, onList, signal()))).toBe(videoId('one'));
  });
});
