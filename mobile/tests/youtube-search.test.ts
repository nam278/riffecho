/**
 * YouTube search parser + request (#209): the InnerTube search response is
 * walked for `videoRenderer` nodes only — shorts (`reelItemRenderer`),
 * channels and playlists are ignored, duplicates collapse, and missing
 * optional fields (duration/views) stay absent instead of breaking the row.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createNativeFetch } from '@/platform/http';
import {
  parseYoutubeSearchResponse,
  searchYouTubeVideos,
  type YoutubeSearchItem,
} from '@/state/youtube-search';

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
    const items = parseYoutubeSearchResponse(fixture);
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
    expect(parseYoutubeSearchResponse(null)).toEqual([]);
    expect(parseYoutubeSearchResponse('x')).toEqual([]);
    expect(parseYoutubeSearchResponse({ error: { code: 400 } })).toEqual([]);
  });
});

describe('searchYouTubeVideos', () => {
  it('POSTs the query to the InnerTube search endpoint and parses the reply', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify(fixture), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    ) as never;
    const items = await searchYouTubeVideos('  learn english  ', { fetchImpl });
    expect(items).toHaveLength(2);
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0];
    expect(String(url)).toContain('youtubei/v1/search');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body).query).toBe('learn english');
  });

  it('returns [] for a blank query without calling fetch', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}')) as never;
    await expect(
      searchYouTubeVideos('   ', { fetchImpl }),
    ).resolves.toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('throws on a non-OK status and on malformed JSON', async () => {
    const failing = vi.fn(async () => new Response('nope', { status: 429 })) as never;
    await expect(
      searchYouTubeVideos('english', { fetchImpl: failing }),
    ).rejects.toThrow();
    const garbled = vi.fn(async () => new Response('not json', { status: 200 })) as never;
    await expect(
      searchYouTubeVideos('english', { fetchImpl: garbled }),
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
    void searchYouTubeVideos('english', { fetchImpl: stalled }).catch(failed);
    await vi.advanceTimersByTimeAsync(11_900);
    expect(failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it('gives up at once when the caller cancels', async () => {
    const cancel = new AbortController();
    const request = searchYouTubeVideos('english', {
      fetchImpl: stalled,
      signal: cancel.signal,
    });
    cancel.abort();
    await expect(request).rejects.toThrow();
  });
});
