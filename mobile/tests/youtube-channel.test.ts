/**
 * Channel replies (mobile spec §6.2): the newest videos of a channel, the
 * next page, and a pasted handle resolved to a channel id. Fixtures are
 * trimmed from real InnerTube replies.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  ChannelNotFoundError,
  fetchChannelVideos,
  fetchMoreChannelVideos,
  resolveChannelHandle,
} from '@/state/youtube-channel';

import pageReply from './fixtures/youtube-channel-page.json';
import channelReply from './fixtures/youtube-channel.json';

const CHANNEL_ID = 'UCsooa4yRKGN_zEE8iknghZA';

function answer(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

function sent(fetchImpl: ReturnType<typeof answer>) {
  const [url, init] = fetchImpl.mock.calls[0] as unknown as [
    string,
    RequestInit,
  ];
  return { url, body: JSON.parse(String(init.body)) as Record<string, unknown> };
}

/** A grid reply with the given items in its grid. */
function grid(...contents: unknown[]) {
  return { contents: { richGridRenderer: { contents } } };
}

describe('fetchChannelVideos', () => {
  it('reads the channel, its newest videos and the next-page token', async () => {
    const fetchImpl = answer(channelReply);
    const page = await fetchChannelVideos(CHANNEL_ID, {
      fetchImpl: fetchImpl as never,
    });
    expect(sent(fetchImpl).url).toContain('youtubei/v1/browse');
    expect(sent(fetchImpl).body).toMatchObject({
      browseId: CHANNEL_ID,
      params: 'EgZ2aWRlb3PyBgQKAjoA',
    });
    expect(page.channel).toEqual({
      channelId: CHANNEL_ID,
      name: 'TED-Ed',
      handle: '@TEDEd',
      subscribersText: '23.1M subscribers',
      avatarUrl: expect.stringMatching(/^https:\/\/yt3\./) as string,
    });
    expect(page.videos[0]).toEqual({
      videoId: 'ngjMB3Cq8tk',
      title: 'Why does it sometimes feel impossible to wake up? - Andrew McHill',
      channel: '',
      durationText: '5:14',
      viewCountText: '542K views',
      publishedText: '1 day ago',
      thumbnailUrl: 'https://i.ytimg.com/vi/ngjMB3Cq8tk/hq720.jpg',
    });
    // A collaboration row is not mistaken for the view count.
    expect(page.videos[1]).toMatchObject({
      videoId: 'Jt-18xu2hGg',
      viewCountText: '869K views',
      publishedText: '6 days ago',
    });
    // The token at the end of the grid, not a sort chip's.
    expect(page.continuation).toBe('next-page-token');
  });

  it('tolerates the older videoRenderer shape and skips other rows', async () => {
    const page = await fetchChannelVideos(CHANNEL_ID, {
      fetchImpl: answer(
        grid(
          {
            richItemRenderer: {
              content: {
                videoRenderer: {
                  videoId: 'abc123XYZ-_',
                  title: { runs: [{ text: 'Old shape' }] },
                  lengthText: { simpleText: '8:38' },
                },
              },
            },
          },
          {
            richItemRenderer: {
              content: {
                lockupViewModel: {
                  contentId: 'PLabc123XYZ',
                  contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST',
                },
              },
            },
          },
          { richItemRenderer: { content: { shortsLockupViewModel: {} } } },
          'junk',
        ),
      ) as never,
    });
    expect(page.videos.map((video) => video.title)).toEqual(['Old shape']);
    expect(page.channel).toBeNull();
    expect(page.continuation).toBeNull();
  });

  it('is empty for a channel without a video grid', async () => {
    const page = await fetchChannelVideos(CHANNEL_ID, {
      fetchImpl: answer({
        contents: { tabs: [] },
        metadata: {
          channelMetadataRenderer: { externalId: CHANNEL_ID, title: 'Quiet' },
        },
      }) as never,
    });
    expect(page.channel?.name).toBe('Quiet');
    expect(page.videos).toEqual([]);
    expect(page.continuation).toBeNull();
  });

  it('cannot read a reply with neither a grid nor a channel', async () => {
    await expect(
      fetchChannelVideos(CHANNEL_ID, {
        fetchImpl: answer({ contents: { tabs: [] } }) as never,
      }),
    ).rejects.toThrow('unreadable');
  });

  it('lists a video once even when the grid repeats it', async () => {
    const item = {
      richItemRenderer: {
        content: {
          videoRenderer: { videoId: 'abc123XYZ-_', title: { simpleText: 'A' } },
        },
      },
    };
    const page = await fetchChannelVideos(CHANNEL_ID, {
      fetchImpl: answer(grid(item, item)) as never,
    });
    expect(page.videos).toHaveLength(1);
  });

  it('says a channel that does not exist was not found', async () => {
    await expect(
      fetchChannelVideos(CHANNEL_ID, {
        fetchImpl: answer({
          alerts: [{ alertRenderer: { type: 'ERROR' } }],
        }) as never,
      }),
    ).rejects.toBeInstanceOf(ChannelNotFoundError);
  });

  it('fails on a reply it cannot read and on a bad id', async () => {
    const fetchImpl = answer({});
    await expect(
      fetchChannelVideos(CHANNEL_ID, { fetchImpl: fetchImpl as never }),
    ).rejects.toThrow();
    const unused = answer({});
    await expect(
      fetchChannelVideos('UCnope', { fetchImpl: unused as never }),
    ).rejects.toThrow();
    expect(unused).not.toHaveBeenCalled();
  });
});

describe('fetchMoreChannelVideos', () => {
  it('sends the token and reads the appended items', async () => {
    const fetchImpl = answer(pageReply);
    const page = await fetchMoreChannelVideos('next-page-token', {
      fetchImpl: fetchImpl as never,
    });
    expect(sent(fetchImpl).body).toMatchObject({
      continuation: 'next-page-token',
    });
    expect(sent(fetchImpl).body).not.toHaveProperty('browseId');
    expect(page.videos).toHaveLength(2);
    expect(page.continuation).toBe('third-page-token');
  });

  it('fails when the reply appends nothing it knows', async () => {
    await expect(
      fetchMoreChannelVideos('token', {
        fetchImpl: answer({ responseContext: {} }) as never,
      }),
    ).rejects.toThrow();
  });
});

describe('resolveChannelHandle', () => {
  it('asks YouTube for the channel id of a handle', async () => {
    const fetchImpl = answer({
      endpoint: { browseEndpoint: { browseId: CHANNEL_ID } },
    });
    await expect(
      resolveChannelHandle('@TEDEd', { fetchImpl: fetchImpl as never }),
    ).resolves.toBe(CHANNEL_ID);
    expect(sent(fetchImpl).url).toContain('youtubei/v1/navigation/resolve_url');
    expect(sent(fetchImpl).body).toMatchObject({
      url: 'https://www.youtube.com/@TEDEd',
    });
  });

  it('says an unknown handle was not found', async () => {
    await expect(
      resolveChannelHandle('@nope', {
        fetchImpl: answer({ error: { code: 404 } }, 404) as never,
      }),
    ).rejects.toBeInstanceOf(ChannelNotFoundError);
    await expect(
      resolveChannelHandle('@video', {
        fetchImpl: answer({
          endpoint: { watchEndpoint: { videoId: 'abc123XYZ-_' } },
        }) as never,
      }),
    ).rejects.toBeInstanceOf(ChannelNotFoundError);
  });
});
