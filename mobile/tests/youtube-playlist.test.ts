/**
 * Playlist replies (mobile spec §6.2): the playlists-only search, a
 * playlist's videos and its next pages. Fixtures are trimmed from real
 * InnerTube replies; podcasts and courses are playlists too.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  fetchMorePlaylistVideos,
  fetchPlaylistVideos,
  PlaylistUnavailableError,
} from '@/state/youtube-playlist';
import { searchYouTubePlaylists } from '@/state/youtube-search';
import { viVideoCount } from '@/state/youtube-format';

import searchReply from './fixtures/youtube-playlist-search.json';
import pageReply from './fixtures/youtube-playlist-page.json';
import listReply from './fixtures/youtube-playlist.json';

const LIST_ID = 'PLEZFal6VaZpjfwbBVbH16rToicwdj6w57';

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

/** A search reply holding these lockups. */
const results = (...lockups: unknown[]) => ({
  contents: lockups.map((lockupViewModel) => ({ lockupViewModel })),
});

const lockup = (contentId: string, contentType: string, title = 'A list') => ({
  contentId,
  contentType,
  metadata: { lockupMetadataViewModel: { title: { content: title } } },
});

describe('searchYouTubePlaylists', () => {
  it('asks for playlists only and keeps podcasts and courses', async () => {
    const fetchImpl = answer(searchReply);
    const playlists = await searchYouTubePlaylists('  listening  ', {
      fetchImpl: fetchImpl as never,
    });
    expect(sent(fetchImpl).url).toContain('youtubei/v1/search');
    expect(sent(fetchImpl).body).toMatchObject({
      query: 'listening',
      params: 'EgIQAw==',
    });
    expect(playlists[0]).toEqual({
      playlistId: LIST_ID,
      title: 'English Listening Practice | Walk & Talk in Australia',
      channel: 'Everyday Australian English with Lauren',
      videoCountText: '33 videos',
      thumbnailUrl: expect.stringMatching(
        /^https:\/\/i\.ytimg\.com\//,
      ) as string,
    });
    expect(
      playlists.map((list) => [list.channel, list.videoCountText]),
    ).toEqual([
      ['Everyday Australian English with Lauren', '33 videos'],
      ['Best English Podcast', '107 episodes'],
      ["Kendra's Language School", '51 lessons'],
    ]);
  });

  it('drops videos, mixes, bad ids, untitled rows and repeats', async () => {
    const playlists = await searchYouTubePlaylists('x', {
      fetchImpl: answer(
        results(
          lockup('abc123XYZ-_', 'LOCKUP_CONTENT_TYPE_VIDEO'),
          lockup('RDmGmI9kGA_fAabc', 'LOCKUP_CONTENT_TYPE_PLAYLIST'),
          lockup('PL bad id here!', 'LOCKUP_CONTENT_TYPE_PLAYLIST'),
          lockup('PLuntitled000001', 'LOCKUP_CONTENT_TYPE_PLAYLIST', ''),
          lockup('PLkept0000000001', 'LOCKUP_CONTENT_TYPE_PLAYLIST', 'Kept'),
          lockup('PLkept0000000001', 'LOCKUP_CONTENT_TYPE_PLAYLIST', 'Again'),
        ),
      ) as never,
    });
    expect(playlists).toEqual([
      {
        playlistId: 'PLkept0000000001',
        title: 'Kept',
        channel: '',
        videoCountText: '',
        thumbnailUrl: '',
      },
    ]);
  });

  it('sends nothing for empty words', async () => {
    const fetchImpl = answer({});
    await expect(
      searchYouTubePlaylists('  ', { fetchImpl: fetchImpl as never }),
    ).resolves.toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('fetchPlaylistVideos', () => {
  it("reads the playlist, its videos and only its own next-page token", async () => {
    const fetchImpl = answer(listReply);
    const page = await fetchPlaylistVideos(LIST_ID, {
      fetchImpl: fetchImpl as never,
    });
    expect(sent(fetchImpl).url).toContain('youtubei/v1/browse');
    expect(sent(fetchImpl).body).toMatchObject({ browseId: `VL${LIST_ID}` });
    expect(page.playlist).toEqual({
      playlistId: LIST_ID,
      title: 'English Listening Practice | Walk & Talk in Australia',
      channel: 'Everyday Australian English with Lauren',
      videoCountText: '33 videos',
      thumbnailUrl: 'https://i.ytimg.com/vi/mGmI9kGA_fA/hqdefault.jpg',
    });
    // Fewer videos than YouTube counts (one is hidden) is not an error.
    expect(page.videos).toHaveLength(2);
    expect(page.videos[0]).toEqual({
      videoId: 'mGmI9kGA_fA',
      title:
        'English Listening Practice | Shopping at a market and cafe in Melbourne',
      channel: 'Everyday Australian English with Lauren',
      durationText: '18:09',
      viewCountText: '734K views',
      publishedText: '11 months ago',
      thumbnailUrl: 'https://i.ytimg.com/vi/mGmI9kGA_fA/hqdefault.jpg',
    });
    // Not the token under the section, which lists other playlists.
    expect(page.continuation).toBe('next-page-token');
  });

  it('ends a short playlist that only has the other-playlists token', async () => {
    const reply = structuredClone(listReply) as never as {
      contents: {
        twoColumnBrowseResultsRenderer: {
          tabs: {
            tabRenderer: {
              content: {
                sectionListRenderer: {
                  contents: { itemSectionRenderer?: { contents: unknown[] } }[];
                };
              };
            };
          }[];
        };
      };
    };
    reply.contents.twoColumnBrowseResultsRenderer.tabs[0]!.tabRenderer.content
      .sectionListRenderer.contents[0]!.itemSectionRenderer!.contents.pop();
    const page = await fetchPlaylistVideos(LIST_ID, {
      fetchImpl: answer(reply) as never,
    });
    expect(page.videos).toHaveLength(2);
    expect(page.continuation).toBeNull();
  });

  it('tells a private or removed playlist from a reply to retry', async () => {
    const refused = {
      alerts: [{ alertRenderer: { type: 'ERROR' } }],
    };
    await expect(
      fetchPlaylistVideos(LIST_ID, { fetchImpl: answer(refused) as never }),
    ).rejects.toBeInstanceOf(PlaylistUnavailableError);
    for (const unreadable of [{}, { contents: {} }]) {
      const failure = await fetchPlaylistVideos(LIST_ID, {
        fetchImpl: answer(unreadable) as never,
      }).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(Error);
      expect(failure).not.toBeInstanceOf(PlaylistUnavailableError);
    }
  });

  it('reads an empty playlist as empty', async () => {
    const page = await fetchPlaylistVideos(LIST_ID, {
      fetchImpl: answer({
        contents: {},
        metadata: { playlistMetadataRenderer: { title: 'Nothing yet' } },
      }) as never,
    });
    expect(page.videos).toEqual([]);
    expect(page.continuation).toBeNull();
  });

  const listed = (...contents: unknown[]) => ({
    contents: { list: [{ itemSectionRenderer: { contents } }] },
    metadata: { playlistMetadataRenderer: { title: 'Daily English' } },
  });

  it('asks again for rows it cannot read rather than call a list empty', async () => {
    const failure = await fetchPlaylistVideos(LIST_ID, {
      fetchImpl: answer(listed({ newVideoRowViewModel: {} })) as never,
    }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(PlaylistUnavailableError);
  });

  it('believes a list that says it has no videos', async () => {
    const page = await fetchPlaylistVideos(LIST_ID, {
      fetchImpl: answer(
        listed({ messageRenderer: { text: { simpleText: 'No videos' } } }),
      ) as never,
    });
    expect(page.videos).toEqual([]);
  });

  it.each(['WL', 'LL', 'LM', 'RDmGmI9kGA_fAabc', 'short', 'PL../../etc/passwd'])(
    'sends nothing for %s',
    async (playlistId) => {
      const fetchImpl = answer(listReply);
      await expect(
        fetchPlaylistVideos(playlistId, { fetchImpl: fetchImpl as never }),
      ).rejects.toBeInstanceOf(PlaylistUnavailableError);
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );
});

describe('fetchMorePlaylistVideos', () => {
  it('reads the next page with its channel names and token', async () => {
    const fetchImpl = answer(pageReply);
    const page = await fetchMorePlaylistVideos('next-page-token', {
      fetchImpl: fetchImpl as never,
    });
    expect(sent(fetchImpl).body).toMatchObject({
      continuation: 'next-page-token',
    });
    expect(page.videos.map((video) => [video.videoId, video.channel])).toEqual([
      ['lBze4H9P23c', 'Learn English Lab'],
      ['o4xZYmU11KQ', 'Learn English Lab'],
    ]);
    expect(page.continuation).toBe('third-page-token');
  });

  it('fails on a reply with no page in it', async () => {
    await expect(
      fetchMorePlaylistVideos('t', { fetchImpl: answer({}) as never }),
    ).rejects.toThrow();
  });
});

describe('viVideoCount', () => {
  it.each([
    ['33 videos', '33 video'],
    ['107 episodes', '107 video'],
    ['51 lessons', '51 video'],
    ['1 video', '1 video'],
    ['1,234 videos', '1.234 video'],
    ['', ''],
  ])('reads %s as %s', (text, shown) => {
    expect(viVideoCount(text)).toBe(shown);
  });
});
