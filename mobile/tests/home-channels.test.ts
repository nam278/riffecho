// @vitest-environment happy-dom
/**
 * Channels on Home (mobile spec §6.2, owner request 2026-12-24): the Video |
 * Kênh filter, the channel view with its newest videos and pages, a pasted
 * channel link, and what survives a trip to the Player. Every request is
 * sent on a tap; a stale reply never lands.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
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
const loadCaptionsMock = vi.fn(
  async (): Promise<unknown> => ({ ok: true, cached: false }),
);
vi.mock('@/platform/captions', () => ({
  loadCaptions: (...args: unknown[]) => loadCaptionsMock(...(args as [])),
}));

vi.mock('@/screens/Settings', () => ({
  SettingsScreen: (props: { onDataCleared: () => void }) =>
    createElement(
      'button',
      { onClick: props.onDataCleared, type: 'button' },
      'Xoá hết',
    ),
}));

import { createRiffStorage, type StorageAreaLike } from '@riff/lib/storage';

import { AppShell } from '@/app/AppShell';
import { runBackLayer } from '@/app/back';
import { HomeScreen } from '@/screens/Home';
import { createBrowseMemory, type BrowseMemory } from '@/state/browse';

import pageReply from './fixtures/youtube-channel-page.json';
import channelReply from './fixtures/youtube-channel.json';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];
const INPUT = 'Link YouTube hoặc từ khoá tìm kiếm';
const TED = 'UCsooa4yRKGN_zEE8iknghZA';
const BBC = 'UCHaHD477h-FeBbVh9Sh7syA';
const THIRD = 'UCvn_XCl_mgQmt3sD753zdJA';

const channelRow = (channelId: string, name: string, handle: string) => ({
  channelRenderer: {
    channelId,
    title: { simpleText: name },
    subscriberCountText: { simpleText: handle },
    videoCountText: { simpleText: '2M subscribers' },
    thumbnail: { thumbnails: [{ url: '//yt3.ggpht.com/a=s176' }] },
  },
});
const videoRow = (videoId: string, title: string) => ({
  videoRenderer: {
    videoId,
    title: { runs: [{ text: title }] },
    ownerText: { runs: [{ text: 'TED-Ed' }] },
  },
});

const SEARCH = {
  contents: [
    channelRow(TED, 'TED-Ed', '@TEDEd'),
    channelRow(BBC, 'BBC Learning', '@bbc'),
    channelRow(THIRD, 'Third Channel', '@third'),
    videoRow('abc123XYZ-_', 'Search Video'),
  ],
};
const CHANNEL_SEARCH = {
  contents: [
    channelRow(TED, 'TED-Ed', '@TEDEd'),
    channelRow(THIRD, 'Third Channel', '@third'),
  ],
};
const FIRST_VIDEO = 'Why does it sometimes feel impossible to wake up?';
const PAGE_TWO_VIDEO = (
  pageReply.onResponseReceivedActions[0]?.appendContinuationItemsAction
    .continuationItems[0] as never as {
    richItemRenderer: {
      content: {
        lockupViewModel: {
          metadata: {
            lockupMetadataViewModel: { title: { content: string } };
          };
        };
      };
    };
  }
).richItemRenderer.content.lockupViewModel.metadata.lockupMetadataViewModel
  .title.content;

type Request = {
  endpoint: 'search' | 'channel-search' | 'browse' | 'page' | 'resolve';
  body: Record<string, unknown>;
  signal: AbortSignal | undefined;
};
let requests: Request[] = [];
type Reply = unknown | ((request: Request) => unknown);

const ok = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200 });

/** Answer each InnerTube endpoint; a function reply may return a promise. */
function youtube(replies: Partial<Record<Request['endpoint'], Reply>> = {}) {
  const all: Record<Request['endpoint'], Reply> = {
    search: SEARCH,
    'channel-search': CHANNEL_SEARCH,
    browse: channelReply,
    page: pageReply,
    resolve: { endpoint: { browseEndpoint: { browseId: TED } } },
    ...replies,
  };
  nativeFetchMock.mockImplementation(async (...args: unknown[]) => {
    const [url, init] = args as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    const endpoint: Request['endpoint'] = url.includes('resolve_url')
      ? 'resolve'
      : url.includes('/browse')
        ? 'continuation' in body
          ? 'page'
          : 'browse'
        : 'params' in body
          ? 'channel-search'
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

const fail = () => new Response('nope', { status: 500 });
const sent = () => requests.map((request) => request.endpoint);

/** A reply held until the test releases it. */
function held() {
  let release: (value: unknown) => void = () => undefined;
  const reply = new Promise((resolve) => {
    release = resolve;
  });
  return { reply: () => reply, release };
}

function fakeStorage() {
  const settings = {
    lookupEnabled: true,
    aiBtwEnabled: false,
    aiProvider: 'gemini',
    aiModel: '',
    aiEffort: '',
    aiManualBaseUrl: '',
    practiceMode: 'watch',
  };
  return {
    getIndex: vi.fn(async () => ({ videoIds: [], settings })),
    getAiKey: vi.fn(async () => null),
    getVideo: vi.fn(async () => null),
  } as never;
}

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

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
}

async function renderHome(
  memory?: BrowseMemory,
  onOpenPlayer: (id: string, mode: string) => void = () => undefined,
  storage: unknown = fakeStorage(),
) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(HomeScreen, {
        storage: storage as never,
        onOpenPlayer: onOpenPlayer as never,
        memory,
      }),
    );
  });
  await settle();
  return container;
}

async function unmountAll() {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
}

async function typeAndSubmit(container: HTMLElement, text: string) {
  const input = container.querySelector<HTMLInputElement>(
    `[aria-label="${INPUT}"]`,
  ) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(input),
    'value',
  )?.set;
  await act(async () => {
    setter?.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    input
      .closest('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
}

async function click(element: Element | null | undefined) {
  expect(element ?? null).not.toBeNull();
  await act(async () => {
    (element as HTMLElement).click();
  });
  await settle();
}

const button = (container: HTMLElement, label: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const byText = (container: HTMLElement, text: string) =>
  [...container.querySelectorAll('button')].find(
    (node) => node.textContent?.trim() === text,
  );
const labels = (container: HTMLElement) =>
  [...container.querySelectorAll('button[aria-label^="Mở "]')].map((node) =>
    node.getAttribute('aria-label'),
  );
const alertText = (container: HTMLElement) =>
  container.querySelector('[role="alert"]')?.textContent ?? '';
const status = (container: HTMLElement) =>
  container.querySelector('[role="status"]')?.textContent ?? '';
const openTed = (container: HTMLElement) =>
  click(button(container, 'Mở kênh TED-Ed'));
const backButton = (container: HTMLElement) =>
  button(container, 'Quay lại kết quả');

async function searched(memory?: BrowseMemory) {
  const container = await renderHome(memory);
  await typeAndSubmit(container, 'ted ed');
  return container;
}

afterEach(async () => {
  await unmountAll();
  requests = [];
  vi.clearAllMocks();
});

describe('search results with channels', () => {
  it('shows up to two matching channels above the videos', async () => {
    youtube();
    const container = await searched();
    expect(labels(container)).toEqual([
      'Mở kênh TED-Ed',
      'Mở kênh BBC Learning',
      'Mở Search Video',
    ]);
    const row = button(container, 'Mở kênh TED-Ed');
    expect(row?.textContent).toContain('@TEDEd · 2 Tr người đăng ký');
    expect(row?.className).toContain('min-h-11');
    expect(row?.querySelector('img')?.parentElement?.className).toContain(
      'rounded-full',
    );
    const filter = container.querySelector('[aria-label="Loại kết quả"]');
    expect(filter?.textContent).toBe('VideoKênh');
    expect(byText(container, 'Video')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(byText(container, 'Video')?.className).toContain('min-h-11');
    expect(sent()).toEqual(['search']);
  });

  it('asks for channels only once, when Kênh is picked', async () => {
    youtube();
    const container = await searched();
    await click(byText(container, 'Kênh'));
    expect(labels(container)).toEqual([
      'Mở kênh TED-Ed',
      'Mở kênh Third Channel',
    ]);
    expect(requests[1]?.body).toMatchObject({ query: 'ted ed' });
    await click(byText(container, 'Video'));
    await click(byText(container, 'Kênh'));
    expect(sent()).toEqual(['search', 'channel-search']);
    // A new search starts again from Video, with its own channel list.
    await typeAndSubmit(container, 'another');
    expect(byText(container, 'Video')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    await click(byText(container, 'Kênh'));
    expect(sent()).toEqual([
      'search',
      'channel-search',
      'search',
      'channel-search',
    ]);
  });

  it('offers a retry when the channel list fails', async () => {
    let failing = true;
    youtube({ 'channel-search': () => (failing ? fail() : CHANNEL_SEARCH) });
    const container = await searched();
    await click(byText(container, 'Kênh'));
    expect(alertText(container)).toContain('Không tìm được kênh');
    failing = false;
    await click(byText(container, 'Thử lại'));
    expect(button(container, 'Mở kênh TED-Ed')).not.toBeNull();
  });

  it('says so when no channel matches', async () => {
    youtube({ 'channel-search': { contents: [] } });
    const container = await searched();
    await click(byText(container, 'Kênh'));
    expect(container.textContent).toContain('Không thấy kênh nào cho “ted ed”');
  });

  it('drops a channel list that answers after a newer search', async () => {
    const slow = held();
    youtube({ 'channel-search': slow.reply });
    const container = await searched();
    await click(byText(container, 'Kênh'));
    expect(status(container)).toBe('Đang tìm kênh…');
    await typeAndSubmit(container, 'another');
    expect(requests[1]?.signal?.aborted).toBe(true);
    await act(async () => slow.release(CHANNEL_SEARCH));
    await settle();
    expect(button(container, 'Mở Search Video')).not.toBeNull();
    expect(byText(container, 'Video')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });
});

describe('the channel view', () => {
  it('lists the newest videos and loads more only on a tap', async () => {
    youtube();
    const container = await searched();
    await openTed(container);
    expect(requests[1]?.body).toMatchObject({ browseId: TED });
    const heading = container.querySelector('h2');
    expect(heading?.textContent).toBe('TED-Ed');
    expect(container.textContent).toContain('@TEDEd · 23,1 Tr người đăng ký');
    expect(container.textContent).toContain('Video mới nhất');
    expect(container.textContent).toContain('5:14 · 542 N lượt xem · 1 ngày trước');
    expect(button(container, 'Mở Search Video')).toBeNull();
    expect(backButton(container)?.className).toContain('size-11');
    expect(sent()).toEqual(['search', 'browse']);

    await click(byText(container, 'Xem thêm'));
    expect(requests[2]?.body).toMatchObject({
      continuation: 'next-page-token',
    });
    expect(labels(container)).toHaveLength(4);
    expect(button(container, `Mở ${PAGE_TWO_VIDEO}`)).not.toBeNull();
  });

  it('returns to the results with their filter and scroll position', async () => {
    youtube();
    const container = await searched();
    await click(byText(container, 'Kênh'));
    const main = container.querySelector('main') as HTMLElement;
    main.scrollTop = 120;
    await openTed(container);
    expect(main.scrollTop).toBe(0);
    await click(backButton(container));
    expect(main.scrollTop).toBe(120);
    expect(byText(container, 'Kênh')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(document.activeElement).toBe(button(container, 'Mở kênh TED-Ed'));
    expect(sent()).toEqual(['search', 'channel-search', 'browse']);
  });

  it('closes on Android back before anything behind it', async () => {
    youtube();
    const container = await searched();
    expect(runBackLayer()).toBe(false);
    await openTed(container);
    let handled = false;
    await act(async () => {
      handled = runBackLayer();
    });
    expect(handled).toBe(true);
    expect(button(container, 'Mở Search Video')).not.toBeNull();
    expect(runBackLayer()).toBe(false);
  });

  it('retries a failed channel load and a failed next page', async () => {
    let failing = true;
    youtube({
      browse: () => (failing ? fail() : channelReply),
      page: () => (failing ? fail() : pageReply),
    });
    const container = await searched();
    await openTed(container);
    expect(alertText(container)).toContain('Không tải được video của kênh');
    failing = false;
    await click(byText(container, 'Thử lại'));
    expect(labels(container)).toHaveLength(2);

    failing = true;
    await click(byText(container, 'Xem thêm'));
    expect(alertText(container)).toContain('Không tải thêm được');
    expect(labels(container)).toHaveLength(2);
    failing = false;
    await click(byText(container, 'Thử lại'));
    expect(labels(container)).toHaveLength(4);
  });

  it('shows an empty channel and a missing one', async () => {
    youtube({
      browse: {
        contents: {},
        metadata: {
          channelMetadataRenderer: { externalId: TED, title: 'TED-Ed' },
        },
      },
    });
    const container = await searched();
    await openTed(container);
    expect(container.textContent).toContain('Kênh này chưa có video');
    expect(byText(container, 'Xem thêm')).toBeUndefined();
    await click(backButton(container));

    youtube({ browse: { alerts: [{ alertRenderer: { type: 'ERROR' } }] } });
    await openTed(container);
    expect(alertText(container)).toContain('Không tìm thấy kênh này');
    expect(byText(container, 'Thử lại')).toBeUndefined();
  });

  it('offers a retry for a channel reply it cannot read', async () => {
    youtube({ browse: { contents: {} } });
    const container = await searched();
    await openTed(container);
    expect(container.textContent).not.toContain('Kênh này chưa có video');
    expect(byText(container, 'Thử lại')).toBeDefined();
  });

  it('ignores the reply of a channel that was left', async () => {
    const slow = held();
    youtube({
      browse: (request: Request) =>
        request.body.browseId === TED ? slow.reply() : { contents: {} },
    });
    const container = await searched();
    await openTed(container);
    expect(status(container)).toBe('Đang tải video của kênh…');
    await click(backButton(container));
    expect(requests[1]?.signal?.aborted).toBe(true);
    await click(button(container, 'Mở kênh BBC Learning'));
    await act(async () => slow.release(channelReply));
    await settle();
    expect(container.querySelector('h2')?.textContent).toBe('BBC Learning');
    expect(labels(container)).toEqual([]);
  });

  it('asks for one next page at a time', async () => {
    const slow = held();
    youtube({ page: slow.reply });
    const container = await searched();
    await openTed(container);
    await click(byText(container, 'Xem thêm'));
    const loading = byText(container, 'Đang tải…');
    expect(loading?.getAttribute('aria-disabled')).toBe('true');
    expect(status(container)).toBe('Đang tải thêm…');
    await click(loading);
    expect(sent()).toEqual(['search', 'browse', 'page']);
    await act(async () => slow.release(pageReply));
    await settle();
    expect(labels(container)).toHaveLength(4);
  });

  it('is left behind by a new search', async () => {
    youtube();
    const container = await searched();
    await openTed(container);
    await typeAndSubmit(container, 'another');
    expect(backButton(container)).toBeNull();
    expect(button(container, 'Mở Search Video')).not.toBeNull();
    expect(runBackLayer()).toBe(false);
  });

  it('opens a tapped video like any result, with the error in its card', async () => {
    youtube();
    const onOpenPlayer = vi.fn();
    const container = await renderHome(undefined, onOpenPlayer);
    await typeAndSubmit(container, 'ted ed');
    await openTed(container);
    loadCaptionsMock.mockImplementationOnce(async () => ({
      ok: false,
      reason: 'no-captions',
    }));
    const card = () =>
      container.querySelector<HTMLButtonElement>(
        `button[aria-label^="Mở ${FIRST_VIDEO}"]`,
      );
    await click(card());
    expect(card()?.parentElement?.textContent).toContain(
      'Video này không có phụ đề',
    );
    await click(card());
    expect(onOpenPlayer).toHaveBeenCalledWith('ngjMB3Cq8tk', 'watch');
  });

  it('keeps its place while a video is opening', async () => {
    youtube();
    const slow = held();
    loadCaptionsMock.mockImplementationOnce(slow.reply as never);
    const container = await searched();
    await openTed(container);
    await click(
      container.querySelector(`button[aria-label^="Mở ${FIRST_VIDEO}"]`),
    );
    expect(backButton(container)?.disabled).toBe(true);
    await act(async () => {
      runBackLayer();
    });
    expect(backButton(container)).not.toBeNull();
    await act(async () => slow.release({ ok: true, cached: false }));
    await settle();
  });
});

describe('a pasted channel link', () => {
  it('resolves the handle and opens the channel, searching nothing', async () => {
    youtube();
    const container = await renderHome();
    await typeAndSubmit(container, 'youtube.com/@TEDEd?si=secret');
    expect(sent()).toEqual(['resolve', 'browse']);
    expect(requests[0]?.body.url).toBe('https://www.youtube.com/@TEDEd');
    expect(JSON.stringify(requests)).not.toContain('secret');
    expect(container.querySelector('h2')?.textContent).toBe('TED-Ed');
    expect(labels(container)).toHaveLength(2);
    // No results behind it: back returns to the recents.
    await click(button(container, 'Quay lại'));
    expect(container.textContent).toContain('Chưa có video nào');
    expect(document.activeElement?.textContent).toBe('Chưa có video nào');
  });

  it('opens a channel id straight away', async () => {
    youtube();
    const container = await renderHome();
    await typeAndSubmit(container, `https://www.youtube.com/channel/${TED}`);
    expect(sent()).toEqual(['browse']);
    expect(container.querySelector('h2')?.textContent).toBe('TED-Ed');
  });

  it('says when the handle does not exist or cannot be reached', async () => {
    youtube({ resolve: () => new Response('{}', { status: 404 }) });
    const container = await renderHome();
    await typeAndSubmit(container, 'youtube.com/@nope');
    expect(alertText(container)).toContain('Không tìm thấy kênh này');
    youtube({ resolve: fail });
    await typeAndSubmit(container, 'youtube.com/@TEDEd');
    expect(alertText(container)).toContain('Không mở được kênh');
    expect(sent()).toEqual(['resolve', 'resolve']);
  });

  it('labels the button Mở and announces the loading', async () => {
    const slow = held();
    youtube({ resolve: slow.reply });
    const container = await renderHome();
    await typeAndSubmit(container, 'youtube.com/@TEDEd');
    expect(status(container)).toBe('Đang tải…');
    expect(container.querySelector('form button')?.textContent).toBe(
      'Đang tải…',
    );
    await act(async () =>
      slow.release({ endpoint: { browseEndpoint: { browseId: TED } } }),
    );
    await settle();
    // The link did its job: the box is free for the next search.
    expect(container.querySelector('input')?.value).toBe('');
  });
});

describe('what Home keeps for the app session', () => {
  it('returns to the channel after a visit to the Player, sending nothing', async () => {
    youtube();
    const memory = createBrowseMemory();
    const container = await searched(memory);
    await openTed(container);
    (container.querySelector('main') as HTMLElement).scrollTop = 300;
    await act(async () => {
      container.querySelector('main')?.dispatchEvent(new Event('scroll'));
    });
    await unmountAll();
    const again = await renderHome(memory);
    expect(again.querySelector('h2')?.textContent).toBe('TED-Ed');
    expect(labels(again)).toHaveLength(2);
    expect((again.querySelector('main') as HTMLElement).scrollTop).toBe(300);
    await click(backButton(again));
    expect(button(again, 'Mở Search Video')).not.toBeNull();
    expect(sent()).toEqual(['search', 'browse']);
  });

  it('offers a retry for what was still loading, rather than resending', async () => {
    const slow = held();
    youtube({ browse: slow.reply });
    const memory = createBrowseMemory();
    const container = await searched(memory);
    await openTed(container);
    await unmountAll();
    expect(requests[1]?.signal?.aborted).toBe(true);
    const again = await renderHome(memory);
    expect(byText(again, 'Thử lại')).toBeDefined();
    expect(sent()).toEqual(['search', 'browse']);
  });
});

describe('Home disclosure', () => {
  it('says keywords and opened channels go to YouTube', async () => {
    const container = await renderHome();
    expect(container.textContent).toContain(
      'Từ khoá và kênh bạn mở được gửi tới YouTube.',
    );
  });
});

describe('leaving in the middle of things', () => {
  it('keeps the earlier results when a search is cut off', async () => {
    youtube();
    const memory = createBrowseMemory();
    const container = await searched(memory);
    // Like the native bridge: an aborted request rejects.
    youtube({
      search: (request: Request) =>
        new Promise((_, reject) => {
          request.signal?.addEventListener('abort', () =>
            reject(new Error('aborted')),
          );
        }),
    });
    await typeAndSubmit(container, 'another');
    await unmountAll();
    await settle();
    const again = await renderHome(memory);
    expect(button(again, 'Mở Search Video')).not.toBeNull();
  });

  it('starts a second channel at its top and keeps the results place', async () => {
    youtube();
    const container = await searched();
    const main = container.querySelector('main') as HTMLElement;
    main.scrollTop = 120;
    await openTed(container);
    main.scrollTop = 500;
    await typeAndSubmit(container, `youtube.com/channel/${BBC}`);
    expect(main.scrollTop).toBe(0);
    await click(backButton(container));
    expect(main.scrollTop).toBe(120);
  });
});

describe('a channel avatar', () => {
  const avatar = (container: HTMLElement) =>
    button(container, 'Mở kênh TED-Ed')!.querySelector('span')!;

  it('shows the first letter until the image arrives, and if it never does', async () => {
    youtube();
    const container = await searched();
    const img = avatar(container).querySelector('img')!;
    expect(avatar(container).textContent).toBe('T');
    expect(img.className).toContain('opacity-0');

    await act(async () => {
      img.dispatchEvent(new Event('error'));
    });
    expect(avatar(container).querySelector('img')).toBeNull();
    expect(avatar(container).textContent).toBe('T');
  });

  it('shows the image once loaded', async () => {
    youtube();
    const container = await searched();
    await act(async () => {
      avatar(container).querySelector('img')!.dispatchEvent(new Event('load'));
    });
    expect(avatar(container).querySelector('img')!.className).not.toContain(
      'opacity-0',
    );
  });
});

describe('a search from the keyboard', () => {
  it('closes the keyboard over the results', async () => {
    youtube();
    const container = await renderHome();
    const input = container.querySelector('input')!;
    input.focus();
    await typeAndSubmit(container, 'ted ed');
    expect(document.activeElement).not.toBe(input);
  });

  it('keeps it for a link that has to be corrected', async () => {
    youtube();
    const container = await renderHome();
    const input = container.querySelector('input')!;
    input.focus();
    await typeAndSubmit(container, 'https://example.com/a');
    expect(document.activeElement).toBe(input);
  });
});

describe('a search that fails', () => {
  it('keeps what was on screen and adds the error', async () => {
    youtube();
    const container = await searched();
    await openTed(container);
    youtube({ search: fail });
    await typeAndSubmit(container, 'another');
    expect(alertText(container)).toContain('Không tìm được video');
    expect(container.querySelector('h2')?.textContent).toBe('TED-Ed');
    await click(backButton(container));
    expect(button(container, 'Mở Search Video')).not.toBeNull();
  });
});

describe('leaving Home while a video is opening', () => {
  it.each([
    ['a result', (container: HTMLElement) =>
      click(button(container, 'Mở Search Video'))],
    ['a pasted link', (container: HTMLElement) =>
      typeAndSubmit(container, 'https://youtu.be/abc123XYZ-_')],
  ])('does not pull the learner into the Player later (%s)', async (_name, open) => {
    youtube();
    const slow = held();
    loadCaptionsMock.mockImplementationOnce(slow.reply as never);
    const onOpenPlayer = vi.fn();
    const container = await renderHome(undefined, onOpenPlayer);
    await typeAndSubmit(container, 'ted ed');
    await open(container);
    expect(loadCaptionsMock).toHaveBeenCalled();
    await unmountAll();
    await act(async () => slow.release({ ok: true, cached: false }));
    await settle();
    expect(onOpenPlayer).not.toHaveBeenCalled();
  });
});

describe('leaving Home while a recent video is opening', () => {
  it('does not pull the learner into the Player later', async () => {
    const storage = createRiffStorage(memoryArea());
    await storage.putVideo({
      videoId: 'dQw4w9WgXcQ',
      title: 'Saved Talk',
      channel: 'Channel',
      durationMs: 60_000,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      transcript: {
        segments: [{ id: 'seg_0', startMs: 0, endMs: 2_000, text: 'hello' }],
        track: 'manual',
        format: 'srv3',
        lang: 'en',
        fetchedAt: 1,
        parserVersion: 1,
      },
    });
    const onOpenPlayer = vi.fn();
    const container = await renderHome(undefined, onOpenPlayer, storage);
    const slow = held();
    const read = storage.getIndex.bind(storage);
    storage.getIndex = async () => {
      await slow.reply();
      return read();
    };
    await click(
      [...container.querySelectorAll('[aria-label]')].find((node) =>
        node.getAttribute('aria-label')?.includes('Saved Talk'),
      ),
    );
    await unmountAll();
    await act(async () => slow.release({}));
    await settle();
    expect(onOpenPlayer).not.toHaveBeenCalled();
  });
});

describe('a reply that was overtaken', () => {
  it('leaves no channel list behind for the next search', async () => {
    const slow = held();
    let asked = 0;
    youtube({
      'channel-search': () => (asked++ === 0 ? slow.reply() : CHANNEL_SEARCH),
    });
    const container = await searched();
    await click(byText(container, 'Kênh'));
    await typeAndSubmit(container, 'another');
    await act(async () => slow.release(CHANNEL_SEARCH));
    await settle();
    await click(byText(container, 'Kênh'));
    expect(sent()).toEqual([
      'search',
      'channel-search',
      'search',
      'channel-search',
    ]);
  });

  it.each([
    ['videos', pageReply as unknown],
    ['failure', 'fail'],
  ])("drops a next page of a channel that was left (%s)", async (_name, late) => {
    const slow = held();
    let asked = 0;
    youtube({ page: () => (asked++ === 0 ? slow.reply() : pageReply) });
    const container = await searched();
    await openTed(container);
    await click(byText(container, 'Xem thêm'));
    await click(backButton(container));
    await click(button(container, 'Mở kênh BBC Learning'));
    await act(async () => slow.release(late === 'fail' ? fail() : late));
    await settle();
    expect(labels(container)).toHaveLength(2);
    expect(alertText(container)).toBe('');

    // The other channel's next page is not blocked by the one left behind.
    await click(byText(container, 'Xem thêm'));
    expect(asked).toBe(2);
    expect(labels(container)).toHaveLength(4);
  });

  it('adds no video a second time from the next page', async () => {
    const appended = pageReply.onResponseReceivedActions[0]!
      .appendContinuationItemsAction.continuationItems as unknown[];
    const first = (
      channelReply.contents.twoColumnBrowseResultsRenderer.tabs
        .flatMap(
          (tab) =>
            (tab as { tabRenderer?: { content?: { richGridRenderer?: { contents: unknown[] } } } })
              .tabRenderer?.content?.richGridRenderer?.contents ?? [],
        )
    )[0];
    youtube({
      page: {
        onResponseReceivedActions: [
          {
            appendContinuationItemsAction: {
              continuationItems: [first, ...appended],
            },
          },
        ],
      },
    });
    const container = await searched();
    await openTed(container);
    await click(byText(container, 'Xem thêm'));
    expect(labels(container)).toHaveLength(4);
  });

  it('opens no channel for a handle that resolves after Home was left', async () => {
    const slow = held();
    youtube({ resolve: slow.reply });
    const memory = createBrowseMemory();
    const container = await renderHome(memory);
    await typeAndSubmit(container, 'youtube.com/@TEDEd');
    await unmountAll();
    await act(async () =>
      slow.release({ endpoint: { browseEndpoint: { browseId: TED } } }),
    );
    await settle();
    expect(memory.browse.view).toBeNull();
    expect(sent()).toEqual(['resolve']);
  });
});

describe('results kept by the app shell', () => {
  function storage() {
    const data = new Map<string, unknown>();
    const area: StorageAreaLike = {
      get: async (keys) => {
        const names =
          keys == null ? [...data.keys()] : Array.isArray(keys) ? keys : [keys];
        return Object.fromEntries(
          names
            .filter((name) => data.has(name as string))
            .map((name) => [name, data.get(name as string)]),
        );
      },
      set: async (items) => {
        for (const [key, value] of Object.entries(items)) data.set(key, value);
      },
      remove: async (keys) => {
        for (const key of Array.isArray(keys) ? keys : [keys]) data.delete(key);
      },
    };
    return createRiffStorage(area);
  }

  async function renderShell() {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    await act(async () => {
      root.render(createElement(AppShell, { storage: storage() }));
    });
    await settle();
    return container;
  }

  const tab = (container: HTMLElement, name: string) =>
    click(
      [...container.querySelectorAll('nav button, [role="tablist"] button')].find(
        (node) => node.textContent?.trim() === name,
      ),
    );

  it('come back after a visit to another tab', async () => {
    youtube();
    const container = await renderShell();
    await typeAndSubmit(container, 'ted ed');
    await tab(container, 'Cài đặt');
    await tab(container, 'Học');
    expect(button(container, 'Mở Search Video')).not.toBeNull();
    expect(sent()).toEqual(['search']);
  });

  it('are forgotten when the data is cleared', async () => {
    youtube();
    const container = await renderShell();
    await typeAndSubmit(container, 'ted ed');
    await tab(container, 'Cài đặt');
    await click(byText(container, 'Xoá hết'));
    expect(button(container, 'Mở Search Video')).toBeNull();
    expect(container.textContent).toContain('Chưa có video nào');
  });
});
