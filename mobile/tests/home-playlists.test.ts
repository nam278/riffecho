// @vitest-environment happy-dom
/**
 * Playlists on Home (mobile spec §6.2): the third result tab, the playlist
 * view and its pages, pasted playlist links, and the source the Player is
 * handed. Every request is sent on a tap.
 */
import { createElement } from 'react';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platform/storage', () => ({
  mobileStorageArea: { remove: vi.fn(async () => undefined) },
}));
vi.mock('@/platform/vi-translation', () => ({
  clearViTranslationCacheForVideo: vi.fn(async () => undefined),
}));
const nativeFetchMock = vi.fn(
  async (..._args: unknown[]): Promise<unknown> => {
    throw new Error('no network in test');
  },
);
vi.mock('@/platform/native-http', () => ({
  nativeFetch: (...args: unknown[]) => nativeFetchMock(...args),
}));
vi.mock('@/platform/speech-synthesis', () => ({
  speakOnDevice: vi.fn(async () => undefined),
  stopOnDeviceSpeech: vi.fn(),
}));
vi.mock('@/platform/tts-playback', () => ({
  unlockAudioContext: vi.fn(() => null),
  playBase64Audio: vi.fn(async () => ({ stop: vi.fn() })),
}));
vi.mock('@/platform/captions', () => ({
  loadCaptions: vi.fn(async () => ({ ok: true, cached: false })),
}));
type PlayerProbe = {
  videoId: string;
  mode: string;
  source?: unknown;
  autoNext?: AutoNextSession;
  onAdvance?: (videoId: string, source: unknown) => void;
  onBack: () => void;
  onModeChange: (mode: string) => void;
};
let player: PlayerProbe | null = null;
vi.mock('@/screens/Player', () => ({
  PlayerScreen: (props: PlayerProbe) => {
    player = props;
    return createElement('p', null, 'Player');
  },
}));

import { AppShell } from '@/app/AppShell';
import { runBackLayer } from '@/app/back';
import { createBrowseMemory, type BrowseMemory } from '@/state/browse';
import { knownChannel } from '@/state/channel-ids';
import type { AutoNextSession } from '@/state/next-video';

import channelReply from './fixtures/youtube-channel.json';
import pageReply from './fixtures/youtube-playlist-page.json';
import searchReply from './fixtures/youtube-playlist-search.json';
import listReply from './fixtures/youtube-playlist.json';
import {
  alertText,
  button,
  byText,
  click,
  fail,
  fakeStorage,
  held,
  labels,
  memoryStorage,
  ok,
  render,
  renderHome,
  settle,
  status,
  typeAndSubmit,
  unmountAll,
} from './home-harness';

const LIST = 'PLEZFal6VaZpjfwbBVbH16rToicwdj6w57';
const LIST_TITLE = 'English Listening Practice | Walk & Talk in Australia';
const OWNER = 'Everyday Australian English with Lauren';
const COURSE_TITLE = 'English Listening Practice (from beginners to experts)';
const FIRST =
  'English Listening Practice | Shopping at a market and cafe in Melbourne';
const SECOND =
  'English Listening Practice | Grocery Shopping at the Supermarket in Australia';
const TED = 'UCsooa4yRKGN_zEE8iknghZA';

const SEARCH = {
  contents: [
    {
      channelRenderer: {
        channelId: TED,
        title: { simpleText: 'TED-Ed' },
      },
    },
    {
      videoRenderer: {
        videoId: 'abc123XYZ-_',
        title: { runs: [{ text: 'Search Video' }] },
      },
    },
  ],
};

type Endpoint =
  | 'search'
  | 'channels'
  | 'playlists'
  | 'channel'
  | 'playlist'
  | 'page';
type Request = {
  endpoint: Endpoint;
  body: Record<string, unknown>;
  signal: AbortSignal | undefined;
};
let requests: Request[] = [];
type Reply = unknown | ((request: Request) => unknown);

function youtube(replies: Partial<Record<Endpoint, Reply>> = {}) {
  const all: Record<Endpoint, Reply> = {
    search: SEARCH,
    channels: { contents: [] },
    playlists: searchReply,
    channel: channelReply,
    playlist: listReply,
    page: pageReply,
    ...replies,
  };
  nativeFetchMock.mockImplementation(async (...args: unknown[]) => {
    const [url, init] = args as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    const endpoint: Endpoint = url.includes('/browse')
      ? 'continuation' in body
        ? 'page'
        : String(body.browseId).startsWith('VL')
          ? 'playlist'
          : 'channel'
      : body.params === 'EgIQAw=='
        ? 'playlists'
        : body.params === 'EgIQAg=='
          ? 'channels'
          : 'search';
    const request = { endpoint, body, signal: init.signal ?? undefined };
    requests.push(request);
    const reply = all[endpoint];
    const value = await (typeof reply === 'function'
      ? (reply as (r: Request) => unknown)(request)
      : reply);
    return value instanceof Response ? value : ok(value);
  });
}

const sent = () => requests.map((request) => request.endpoint);
const tab = (container: HTMLElement, name: string) => byText(container, name);
const openList = (container: HTMLElement) =>
  click(button(container, `Mở playlist ${LIST_TITLE}`));
const backButton = (container: HTMLElement) =>
  button(container, 'Quay lại kết quả');
const main = (container: HTMLElement) =>
  container.querySelector('main') as HTMLElement;

async function searched(
  memory?: BrowseMemory,
  onOpenPlayer?: (...args: never[]) => void,
) {
  const container = await renderHome(memory, onOpenPlayer);
  await typeAndSubmit(container, 'listening');
  return container;
}

async function onPlaylistTab(
  memory?: BrowseMemory,
  onOpenPlayer?: (...args: never[]) => void,
) {
  const container = await searched(memory, onOpenPlayer);
  await click(tab(container, 'Playlist'));
  return container;
}

afterEach(async () => {
  await unmountAll();
  requests = [];
  player = null;
  vi.clearAllMocks();
});

describe('the Playlist tab', () => {
  it('asks only when picked, once, and lists playlists, podcasts and courses', async () => {
    youtube();
    const container = await searched();
    expect(
      container.querySelector('[aria-label="Loại kết quả"]')?.textContent,
    ).toBe('VideoKênhPlaylist');
    expect(tab(container, 'Playlist')?.className).toContain('min-h-11');
    expect(sent()).toEqual(['search']);

    await click(tab(container, 'Playlist'));
    expect(requests[1]?.body).toMatchObject({ query: 'listening' });
    expect(labels(container)).toEqual([
      `Mở playlist ${LIST_TITLE}`,
      'Mở playlist Daily English listening practice | B1/B2',
      `Mở playlist ${COURSE_TITLE}`,
    ]);
    const row = button(container, `Mở playlist ${LIST_TITLE}`)!;
    expect(row.className).toContain('min-h-11');
    expect(row.querySelector('img')?.getAttribute('src')).toContain('ytimg');
    expect(row.textContent).toContain(`33 video · ${OWNER}`);
    expect(container.textContent).toContain('107 video · Best English Podcast');
    expect(container.textContent).toContain("51 video · Kendra's Language School");

    await click(tab(container, 'Video'));
    await click(tab(container, 'Playlist'));
    expect(sent()).toEqual(['search', 'playlists']);
  });

  it('says it is searching, then that nothing matched', async () => {
    const slow = held();
    youtube({ playlists: slow.reply });
    const container = await onPlaylistTab();
    expect(status(container)).toBe('Đang tìm playlist…');
    expect(container.textContent).toContain('Đang tìm playlist…');
    await act(async () => slow.release({ contents: [] }));
    await settle();
    expect(container.textContent).toContain(
      'Không thấy playlist nào cho “listening”',
    );
  });

  it('offers a retry when the search fails', async () => {
    let failing = true;
    youtube({ playlists: () => (failing ? fail() : searchReply) });
    const container = await onPlaylistTab();
    expect(alertText(container)).toContain('Không tìm được playlist');
    failing = false;
    await click(byText(container, 'Thử lại'));
    expect(button(container, `Mở playlist ${LIST_TITLE}`)).not.toBeNull();
  });

  it('keeps a channel search running when Playlist is picked', async () => {
    const slow = held();
    youtube({ channels: slow.reply });
    const container = await searched();
    await click(tab(container, 'Kênh'));
    await click(tab(container, 'Playlist'));
    expect(requests[1]?.signal?.aborted).toBe(false);
    await act(async () => slow.release({ contents: [] }));
    await settle();
    await click(tab(container, 'Kênh'));
    expect(container.textContent).toContain('Không thấy kênh nào');
  });

  it('drops a reply that a newer search overtook', async () => {
    const slow = held();
    youtube({ playlists: slow.reply });
    const container = await onPlaylistTab();
    await typeAndSubmit(container, 'another');
    expect(requests[1]?.signal?.aborted).toBe(true);
    await act(async () => slow.release(searchReply));
    await settle();
    expect(tab(container, 'Video')?.getAttribute('aria-pressed')).toBe('true');
    expect(button(container, `Mở playlist ${LIST_TITLE}`)).toBeNull();
  });
});

describe('the playlist view', () => {
  it('lists the videos, then the next page on a tap', async () => {
    youtube();
    const container = await onPlaylistTab();
    await openList(container);
    expect(requests[2]?.body).toMatchObject({ browseId: `VL${LIST}` });
    const heading = container.querySelector('h2');
    expect(heading?.textContent).toBe(LIST_TITLE);
    expect(document.activeElement).toBe(heading);
    expect(container.textContent).toContain(`33 video · ${OWNER}`);
    expect(container.textContent).toContain('Video trong playlist');
    expect(
      container.querySelector(`section[aria-label="Playlist ${LIST_TITLE}"]`),
    ).not.toBeNull();
    expect(backButton(container)?.className).toContain('size-11');
    // 33 counted, fewer sent: nothing is said to have failed.
    expect(labels(container)).toEqual([`Mở ${FIRST}`, `Mở ${SECOND}`]);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    // The header names the owner: the rows keep their line for the rest.
    expect(button(container, `Mở ${FIRST}`)?.textContent).toContain(
      '18:09 · 734 N lượt xem',
    );
    expect(button(container, `Mở ${FIRST}`)?.textContent).not.toContain(OWNER);

    await click(byText(container, 'Xem thêm'));
    expect(requests[3]?.body).toMatchObject({
      continuation: 'next-page-token',
    });
    expect(labels(container)).toHaveLength(4);
  });

  it('names the channel of a video that is not the owner’s', async () => {
    const reply = JSON.parse(
      JSON.stringify(listReply).replace(
        `"content":"${OWNER}"`,
        '"content":"A guest channel"',
      ),
    ) as unknown;
    youtube({ playlist: reply });
    const container = await onPlaylistTab();
    await openList(container);
    expect(button(container, `Mở ${FIRST}`)?.textContent).toContain(
      'A guest channel · 18:09',
    );
    expect(button(container, `Mở ${SECOND}`)?.textContent).not.toContain(OWNER);
  });

  it('returns to the tab, the scroll position and the tapped row', async () => {
    youtube();
    const container = await onPlaylistTab();
    main(container).scrollTop = 120;
    await openList(container);
    expect(main(container).scrollTop).toBe(0);
    await click(backButton(container));
    expect(main(container).scrollTop).toBe(120);
    expect(tab(container, 'Playlist')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(document.activeElement).toBe(
      button(container, `Mở playlist ${LIST_TITLE}`),
    );
    expect(sent()).toEqual(['search', 'playlists', 'playlist']);
  });

  it('closes on Android back', async () => {
    youtube();
    const container = await onPlaylistTab();
    await openList(container);
    await act(async () => {
      expect(runBackLayer()).toBe(true);
    });
    expect(button(container, `Mở playlist ${LIST_TITLE}`)).not.toBeNull();
    expect(runBackLayer()).toBe(false);
  });

  it('loads, retries a failed load and a failed next page', async () => {
    let failing = true;
    const slow = held();
    youtube({ playlist: slow.reply });
    const container = await onPlaylistTab();
    await openList(container);
    expect(status(container)).toBe('Đang tải playlist…');
    youtube({
      playlist: () => (failing ? fail() : listReply),
      page: () => (failing ? fail() : pageReply),
    });
    await act(async () => slow.release(fail()));
    await settle();
    expect(alertText(container)).toContain('Không tải được playlist');
    failing = false;
    await click(byText(container, 'Thử lại'));
    expect(labels(container)).toHaveLength(2);

    failing = true;
    await click(byText(container, 'Xem thêm'));
    expect(alertText(container)).toContain('Không tải thêm được');
    failing = false;
    await click(byText(container, 'Thử lại'));
    expect(labels(container)).toHaveLength(4);
  });

  it('says a private or removed playlist cannot be opened, with no retry', async () => {
    youtube({ playlist: { alerts: [{ alertRenderer: { type: 'ERROR' } }] } });
    const container = await onPlaylistTab();
    await openList(container);
    expect(alertText(container)).toBe(
      'Playlist này riêng tư hoặc không còn nữa.',
    );
    expect(byText(container, 'Thử lại')).toBeUndefined();
  });

  it('says so when a playlist has no video to watch', async () => {
    youtube({
      playlist: {
        contents: {},
        metadata: { playlistMetadataRenderer: { title: 'Empty one' } },
      },
    });
    const container = await onPlaylistTab();
    await openList(container);
    expect(container.textContent).toContain(
      'Playlist này chưa có video nào xem được.',
    );
  });

  it('is still there after the Player, and resends nothing', async () => {
    youtube();
    const memory = createBrowseMemory();
    const container = await onPlaylistTab(memory);
    await openList(container);
    await unmountAll();
    const again = await renderHome(memory);
    expect(labels(again)).toEqual([`Mở ${FIRST}`, `Mở ${SECOND}`]);
    expect(sent()).toEqual(['search', 'playlists', 'playlist']);
  });

  it('offers a retry for what was still loading when Home was left', async () => {
    const slow = held();
    youtube({ playlists: slow.reply });
    const memory = createBrowseMemory();
    await onPlaylistTab(memory);
    await unmountAll();
    const again = await renderHome(memory);
    expect(alertText(again)).toContain('Không tìm được playlist');
    expect(sent()).toEqual(['search', 'playlists']);
  });
});

describe('a pasted playlist link', () => {
  it('opens the playlist, sending its id and nothing else of the link', async () => {
    youtube();
    const container = await renderHome();
    await typeAndSubmit(
      container,
      `youtube.com/playlist?list=${LIST}&si=secret`,
    );
    expect(sent()).toEqual(['playlist']);
    expect(JSON.stringify(requests)).not.toContain('secret');
    // The reply names what the link did not.
    expect(container.querySelector('h2')?.textContent).toBe(LIST_TITLE);
    expect(container.textContent).toContain(`33 video · ${OWNER}`);
    expect(container.querySelector('input')?.value).toBe('');
    await click(button(container, 'Quay lại'));
    expect(container.textContent).toContain('Chưa có video nào');
  });

  it.each([
    ['WL', 'Playlist này cần đăng nhập YouTube nên không mở được.'],
    ['LL', 'Playlist này cần đăng nhập YouTube nên không mở được.'],
    ['LM', 'Playlist này cần đăng nhập YouTube nên không mở được.'],
    ['RDmGmI9kGA_fA', 'Playlist mix này chưa mở được trong app.'],
    ['RDCLAK5uy_abcdefghij', 'Playlist mix này chưa mở được trong app.'],
  ])('refuses list=%s with one message and no request', async (list, message) => {
    youtube();
    const container = await renderHome();
    expect(container.querySelector('form button')?.textContent).toBe('Tìm');
    await typeAndSubmit(container, `youtube.com/playlist?list=${list}`);
    expect(alertText(container)).toBe(message);
    expect(container.querySelector('form button')?.textContent).toBe('Mở');
    expect(sent()).toEqual([]);
  });
});

describe('what a video was opened from', () => {
  it('is the playlist and place, from a playlist view', async () => {
    youtube();
    const onOpenPlayer = vi.fn();
    const container = await onPlaylistTab(undefined, onOpenPlayer);
    await openList(container);
    await click(button(container, `Mở ${SECOND}`));
    expect(onOpenPlayer).toHaveBeenCalledWith('cyuINGUe95Y', 'watch', {
      kind: 'playlist',
      playlistId: LIST,
      title: LIST_TITLE,
      row: 2,
      linkIndex: null,
    });
  });

  it('is the channel and place, from a channel view', async () => {
    youtube();
    const onOpenPlayer = vi.fn();
    const container = await searched(undefined, onOpenPlayer);
    await click(button(container, 'Mở kênh TED-Ed'));
    await click(
      container.querySelector('button[aria-label^="Mở Why does it"]'),
    );
    expect(onOpenPlayer).toHaveBeenCalledWith('ngjMB3Cq8tk', 'watch', {
      kind: 'channel',
      channelId: TED,
      name: 'TED-Ed',
      row: 1,
    });
  });

  it.each([
    ['a search result', async (container: HTMLElement) => {
      await typeAndSubmit(container, 'listening');
      await click(button(container, 'Mở Search Video'));
    }],
    ['a video link alone', (container: HTMLElement) =>
      typeAndSubmit(container, 'https://youtu.be/abc123XYZ-_')],
    ['a video link in a Mix', (container: HTMLElement) =>
      typeAndSubmit(
        container,
        'https://youtu.be/abc123XYZ-_?list=RDabc123XYZ-_',
      )],
  ])('is nothing for %s', async (_name, open) => {
    youtube();
    const onOpenPlayer = vi.fn();
    const container = await renderHome(undefined, onOpenPlayer);
    await open(container);
    expect(onOpenPlayer.mock.calls).toEqual([
      ['abc123XYZ-_', 'watch', undefined],
    ]);
  });

  it('is the playlist named in a video link, sending no list request', async () => {
    youtube();
    const onOpenPlayer = vi.fn();
    const container = await renderHome(undefined, onOpenPlayer);
    await typeAndSubmit(
      container,
      `https://www.youtube.com/watch?v=mGmI9kGA_fA&list=${LIST}&index=5`,
    );
    expect(onOpenPlayer).toHaveBeenCalledWith('mGmI9kGA_fA', 'watch', {
      kind: 'playlist',
      playlistId: LIST,
      title: null,
      row: null,
      linkIndex: 5,
    });
    expect(sent()).toEqual([]);
  });

  it('keeps the channel a search row links to for the video it opens', async () => {
    const channelId = 'UCsooa4yRKGN_zEE8iknghZA';
    youtube({
      search: {
        contents: [
          {
            videoRenderer: {
              videoId: 'abc123XYZ-_',
              title: { runs: [{ text: 'Search Video' }] },
              ownerText: {
                runs: [
                  {
                    text: 'TED-Ed',
                    navigationEndpoint: {
                      browseEndpoint: { browseId: channelId },
                    },
                  },
                ],
              },
            },
          },
        ],
      },
    });
    const container = await render(
      createElement(AppShell, { storage: memoryStorage() }),
    );
    await typeAndSubmit(container, 'listening');
    await click(button(container, 'Mở Search Video'));

    expect(player?.videoId).toBe('abc123XYZ-_');
    expect(knownChannel('abc123XYZ-_')).toBe(channelId);
  });

  it('gives the Player the open list and follows it to the next video', async () => {
    youtube();
    const storage = memoryStorage();
    const container = await render(createElement(AppShell, { storage }));
    await typeAndSubmit(container, 'listening');
    await click(tab(container, 'Playlist'));
    await openList(container);
    await click(button(container, `Mở ${FIRST}`));

    const session = player!.autoNext!;
    const listed = session.lists.get(`playlist:${LIST}`);
    expect(listed?.videos[0]?.title).toBe(FIRST);
    const next = { ...(player!.source as object), row: 2 };
    await act(async () => player!.onAdvance!('mGmI9kGA_fA', next));

    expect(player).toMatchObject({ videoId: 'mGmI9kGA_fA', source: next });
    expect(player!.autoNext).toBe(session);
  });

  it('reaches the Player, stays through a mode change and is then forgotten', async () => {
    youtube();
    const storage = memoryStorage();
    const container = await render(createElement(AppShell, { storage }));
    await typeAndSubmit(container, `youtu.be/mGmI9kGA_fA?list=${LIST}`);
    const source = {
      kind: 'playlist',
      playlistId: LIST,
      title: null,
      row: null,
      linkIndex: null,
    };
    expect(player?.source).toEqual(source);
    await act(async () => player?.onModeChange('dictation'));
    await settle();
    expect(player?.source).toEqual(source);

    await act(async () => player?.onBack());
    await settle();
    await typeAndSubmit(container, 'https://youtu.be/abc123XYZ-_');
    expect(player?.videoId).toBe('abc123XYZ-_');
    expect(player?.source).toBeUndefined();
  });
});

describe('Home disclosure', () => {
  it('says keywords, channels and playlists go to YouTube', async () => {
    const container = await renderHome(undefined, undefined, fakeStorage());
    expect(container.textContent).toContain(
      'Từ khoá, kênh và playlist bạn mở được gửi tới YouTube.',
    );
  });
});
