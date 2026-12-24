/**
 * YouTube search parser + request (#209): the InnerTube search response is
 * walked for `videoRenderer` and `channelRenderer` nodes — shorts
 * (`reelItemRenderer`) and playlists are ignored, duplicates collapse, bad ids
 * are dropped, and missing optional fields (duration/views) stay absent
 * instead of breaking the row.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createNativeFetch } from '@/platform/http';
import {
  parseYoutubeSearchResponse,
  searchYouTube,
  searchYouTubeChannels,
  type YoutubeChannel,
  type YoutubeSearchItem,
} from '@/state/youtube-search';

import channelSearchReply from './fixtures/youtube-channel-search.json';
import searchReply from './fixtures/youtube-search.json';

const answer = (body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));

const fixture = {
  contents: {
    twoColumnSearchResultsRenderer: {
      primaryContents: {
        sectionListRenderer: {
          contents: [
            {
              itemSectionRenderer: {
                contents: [
                  {
                    videoRenderer: {
                      videoId: 'abc123XYZ-_',
                      title: { runs: [{ text: 'Learn English ' }, { text: 'Speaking' }] },
                      ownerText: {
                        runs: [{ text: 'English Class', navigationEndpoint: {} }],
                      },
                      lengthText: { simpleText: '8:38' },
                      viewCountText: { simpleText: '319,708 views' },
                      publishedTimeText: { simpleText: '3 years ago' },
                      thumbnail: {
                        thumbnails: [
                          { url: 'https://i.ytimg.com/vi/abc123XYZ-_/default.jpg' },
                          { url: 'https://i.ytimg.com/vi/abc123XYZ-_/mqdefault.jpg' },
                        ],
                      },
                    },
                  },
                  // Shorts and channels are not watch targets here.
                  { reelItemRenderer: { videoId: 'short000001' } },
                  { channelRenderer: { channelId: 'UCxxxx' } },
                  {
                    videoRenderer: {
                      videoId: 'noMeta00001',
                      title: { runs: [{ text: 'Bare bones' }] },
                    },
                  },
                  // Duplicate of the first hit collapses.
                  { videoRenderer: { videoId: 'abc123XYZ-_', title: { runs: [{ text: 'Dup' }] } } },
                  // No title / no id never renders a card.
                  { videoRenderer: { title: { runs: [{ text: 'No id' }] } } },
                  { videoRenderer: { videoId: 'noTitle0001' } },
                  'junk',
                  null,
                ],
              },
            },
          ],
        },
      },
    },
  },
};

describe('parseYoutubeSearchResponse', () => {
  it('extracts videoRenderer rows with meta, biggest thumbnail, deduped', () => {
    const items = parseYoutubeSearchResponse(fixture).videos;
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual<YoutubeSearchItem>({
      videoId: 'abc123XYZ-_',
      title: 'Learn English Speaking',
      channel: 'English Class',
      durationText: '8:38',
      viewCountText: '319,708 views',
      thumbnailUrl: 'https://i.ytimg.com/vi/abc123XYZ-_/mqdefault.jpg',
    });
    expect(items[1].videoId).toBe('noMeta00001');
    expect(items[1].channel).toBe('');
    expect(items[1].durationText).toBeUndefined();
    expect(items[1].thumbnailUrl).toBe('');
  });

  it('tolerates non-object payloads', () => {
    const empty = { videos: [], channels: [] };
    expect(parseYoutubeSearchResponse(null)).toEqual(empty);
    expect(parseYoutubeSearchResponse('x')).toEqual(empty);
    expect(parseYoutubeSearchResponse({ error: { code: 400 } })).toEqual(empty);
  });

  it('reads channels from a real reply, telling handle from subscribers', () => {
    const { channels, videos } = parseYoutubeSearchResponse(searchReply);
    expect(videos.map((item) => item.videoId)).toHaveLength(2);
    expect(channels).toEqual<YoutubeChannel[]>([
      {
        channelId: 'UCsooa4yRKGN_zEE8iknghZA',
        name: 'TED-Ed',
        handle: '@TEDEd',
        subscribersText: '23.1M subscribers',
        avatarUrl: expect.stringMatching(
          /^https:\/\/yt3\.ggpht\.com\/.+=s176-/,
        ) as string,
      },
    ]);
  });

  it('reads handle and subscribers whichever field carries them', () => {
    const { channels } = parseYoutubeSearchResponse({
      channelRenderer: {
        channelId: 'UCsooa4yRKGN_zEE8iknghZA',
        title: { simpleText: 'TED-Ed' },
        subscriberCountText: { simpleText: '1.2K subscribers' },
        videoCountText: { runs: [{ text: '@TEDEd' }] },
      },
    });
    expect(channels[0]).toMatchObject({
      handle: '@TEDEd',
      subscribersText: '1.2K subscribers',
      avatarUrl: '',
    });
  });

  it('drops ids that are not a video or a channel id', () => {
    const { channels, videos } = parseYoutubeSearchResponse([
      { channelRenderer: { channelId: 'UCshort', title: { simpleText: 'x' } } },
      {
        channelRenderer: {
          channelId: 'PLsooa4yRKGN_zEE8iknghZAa',
          title: { simpleText: 'x' },
        },
      },
      { videoRenderer: { videoId: 'a&b=c', title: { runs: [{ text: 'x' }] } } },
    ]);
    expect(channels).toEqual([]);
    expect(videos).toEqual([]);
  });
});

describe('searchYouTubeChannels', () => {
  it('asks for channels only and parses them', async () => {
    const fetchImpl = answer(channelSearchReply);
    const channels = await searchYouTubeChannels(' TED-Ed ', {
      fetchImpl: fetchImpl as never,
    });
    expect(channels).toHaveLength(3);
    expect(channels[0].handle).toBe('@TEDEd');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toContain('youtubei/v1/search');
    expect(JSON.parse(String(init.body))).toMatchObject({
      query: 'TED-Ed',
      params: 'EgIQAg==',
    });
  });
});

describe('searchYouTube', () => {
  it('POSTs the query to the InnerTube search endpoint and parses the reply', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify(fixture), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    ) as never;
    const { videos } = await searchYouTube('  learn english  ', { fetchImpl });
    expect(videos).toHaveLength(2);
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0];
    expect(String(url)).toContain('youtubei/v1/search');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body).query).toBe('learn english');
  });

  it('returns [] for a blank query without calling fetch', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}')) as never;
    await expect(
      searchYouTube('   ', { fetchImpl }),
    ).resolves.toEqual({ videos: [], channels: [] });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('throws on a non-OK status and on malformed JSON', async () => {
    const failing = vi.fn(async () => new Response('nope', { status: 429 })) as never;
    await expect(
      searchYouTube('english', { fetchImpl: failing }),
    ).rejects.toThrow();
    const garbled = vi.fn(async () => new Response('not json', { status: 200 })) as never;
    await expect(
      searchYouTube('english', { fetchImpl: garbled }),
    ).rejects.toThrow();
  });
});

describe('a stalled InnerTube request', () => {
  /** The real native fetch over a bridge that never answers. */
  const stalled = createNativeFetch({
    request: () => new Promise(() => undefined),
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives up after 12 s', async () => {
    vi.useFakeTimers();
    const failed = vi.fn();
    void searchYouTube('english', { fetchImpl: stalled }).catch(failed);
    await vi.advanceTimersByTimeAsync(11_900);
    expect(failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it('gives up at once when the caller cancels', async () => {
    const cancel = new AbortController();
    const request = searchYouTube('english', {
      fetchImpl: stalled,
      signal: cancel.signal,
    });
    cancel.abort();
    await expect(request).rejects.toThrow();
  });
});

describe('the channel of a result row', () => {
  const row = (browseId: unknown) => ({
    videoRenderer: {
      videoId: 'ngjMB3Cq8tk',
      title: { simpleText: 'A talk' },
      ownerText: {
        runs: [
          {
            text: 'TED-Ed',
            navigationEndpoint: { browseEndpoint: { browseId } },
          },
        ],
      },
    },
  });

  it('is told by the id the row links to', () => {
    const channelId = 'UCsooa4yRKGN_zEE8iknghZA';

    expect(parseYoutubeSearchResponse(row(channelId)).videos[0]).toMatchObject({
      channelId,
    });
  });

  it('is left out when the link is not a channel id', () => {
    expect(
      parseYoutubeSearchResponse(row('FEsubscriptions')).videos[0],
    ).not.toHaveProperty('channelId');
  });
});
