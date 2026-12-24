// @vitest-environment happy-dom
/**
 * **Phát tiếp theo** on Home's result rows (mobile spec §6.3): it lines a
 * video up, never opens it and sends nothing.
 */
import { createElement } from 'react';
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
  loadCaptions: () => loadCaptionsMock(),
}));
type PlayerProbe = { autoNext: AutoNextSession };
let player: PlayerProbe | null = null;
vi.mock('@/screens/Player', () => ({
  PlayerScreen: (props: PlayerProbe) => {
    player = props;
    return createElement('p', null, 'Player');
  },
}));

import { AppShell } from '@/app/AppShell';
import { HomeScreen } from '@/screens/Home';
import type { AutoNextSession } from '@/state/next-video';
import { createPlayQueue, MAX_QUEUE, type PlayQueue } from '@/state/play-queue';

import channelReply from './fixtures/youtube-channel.json';
import listReply from './fixtures/youtube-playlist.json';
import {
  button,
  byText,
  click,
  memoryStorage,
  ok,
  render,
  settle,
  status as said,
  typeAndSubmit,
  unmountAll,
} from './home-harness';

const LIST = 'PLEZFal6VaZpjfwbBVbH16rToicwdj6w57';
const OWNER = 'Everyday Australian English with Lauren';
const FIRST =
  'English Listening Practice | Shopping at a market and cafe in Melbourne';
const SECOND =
  'English Listening Practice | Grocery Shopping at the Supermarket in Australia';
const TED = 'UCsooa4yRKGN_zEE8iknghZA';

const found = (videoId: string, title: string) => ({
  videoRenderer: {
    videoId,
    title: { runs: [{ text: title }] },
    ownerText: { runs: [{ text: 'English Class' }] },
    lengthText: { simpleText: '8:38' },
  },
});
const SEARCH = {
  contents: [
    { channelRenderer: { channelId: TED, title: { simpleText: 'TED-Ed' } } },
    found('abc123XYZ-_', 'Lesson One'),
    found('def456XYZ-_', 'Lesson Two'),
  ],
};

function youtube() {
  nativeFetchMock.mockImplementation(async (...args: unknown[]) => {
    const [url, init] = args as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { browseId?: string };
    if (!url.includes('/browse')) return ok(SEARCH);
    return ok(body.browseId?.startsWith('VL') ? listReply : channelReply);
  });
}

async function home(
  queue: PlayQueue = createPlayQueue(),
  { autoNext = true, query = 'lessons' } = {},
) {
  youtube();
  const storage = memoryStorage();
  await storage.updateSettings({ autoNext });
  const onOpenPlayer = vi.fn();
  const container = await render(
    createElement(HomeScreen, { storage, onOpenPlayer, queue }),
  );
  await typeAndSubmit(container, query);
  return { container, queue, storage, onOpenPlayer };
}

const add = (container: HTMLElement, title: string) =>
  button(container, `Phát tiếp theo: ${title}`);
const remove = (container: HTMLElement, title: string) =>
  button(container, `Bỏ khỏi hàng chờ: ${title}`);
const ids = (queue: PlayQueue) => queue.items().map((item) => item.videoId);
const offLines = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-auto-next-off]')].map(
    (node) => node.textContent,
  );

afterEach(async () => {
  await unmountAll();
  player = null;
  vi.clearAllMocks();
});

describe('a search row', () => {
  it('lines videos up in the order of the taps, without opening them', async () => {
    const { container, queue, onOpenPlayer } = await home();
    const asked = nativeFetchMock.mock.calls.length;

    await click(add(container, 'Lesson Two'));
    await click(add(container, 'Lesson One'));

    expect(ids(queue)).toEqual(['def456XYZ-_', 'abc123XYZ-_']);
    expect(queue.items()[0]).toMatchObject({
      title: 'Lesson Two',
      channel: 'English Class',
      durationText: '8:38',
    });
    expect(onOpenPlayer).not.toHaveBeenCalled();
    expect(loadCaptionsMock).not.toHaveBeenCalled();
    expect(nativeFetchMock.mock.calls).toHaveLength(asked);
    expect(said(container)).toBe(
      'Đã thêm “Lesson One” vào hàng chờ, vị trí 2.',
    );
  });

  it('shows that it is in, and takes it out on a second tap', async () => {
    const { container, queue } = await home();
    const control = add(container, 'Lesson One')!;
    expect(control.className).toContain('size-[44px]');
    control.focus();
    await click(control);

    expect(add(container, 'Lesson One')).toBeNull();
    expect(remove(container, 'Lesson One')).toBe(control);
    expect(document.activeElement).toBe(control);
    expect(control.textContent).toBe('1');
    await click(control);
    expect(ids(queue)).toEqual([]);
    expect(add(container, 'Lesson One')).toBe(control);
    expect(said(container)).toBe('Đã bỏ “Lesson One” khỏi hàng chờ.');
  });

  it('still opens the video from the row itself', async () => {
    const { container, queue, onOpenPlayer } = await home();

    await click(button(container, 'Mở Lesson One'));

    expect(onOpenPlayer).toHaveBeenCalledTimes(1);
    expect(ids(queue)).toEqual([]);
  });

  it('says when the queue is full', async () => {
    const queue = createPlayQueue();
    for (let i = 0; i < MAX_QUEUE; i += 1) {
      queue.toggle({
        videoId: `v${i}`,
        title: `V${i}`,
        channel: '',
        durationText: '',
        thumbnailUrl: '',
      });
    }
    const { container } = await home(queue);

    await click(add(container, 'Lesson One'));

    expect(queue.items()).toHaveLength(MAX_QUEUE);
    expect(container.textContent).toContain('Hàng chờ đã đủ 50 video.');
    expect(said(container)).toBe('Hàng chờ đã đủ 50 video.');
  });
});

describe('the list views', () => {
  it('queue a playlist row with the owner its header names', async () => {
    const { container, queue } = await home(createPlayQueue(), {
      query: `https://www.youtube.com/playlist?list=${LIST}`,
    });

    await click(add(container, SECOND));
    await click(add(container, FIRST));

    expect(queue.items().map((item) => [item.title, item.channel])).toEqual([
      [SECOND, OWNER],
      [FIRST, OWNER],
    ]);
  });

  it('have the button on every channel row', async () => {
    const { container } = await home();
    await click(button(container, 'Mở kênh TED-Ed'));

    const rows = container.querySelectorAll('button[aria-label^="Mở "]');
    expect(rows.length).toBeGreaterThan(1);
    expect(
      container.querySelectorAll('button[aria-label^="Phát tiếp theo: "]'),
    ).toHaveLength(rows.length);
  });
});

describe('with Tự chuyển video off', () => {
  it('says so under the first video queued, once, and switches it on', async () => {
    const { container, storage } = await home(createPlayQueue(), {
      autoNext: false,
    });
    expect(offLines(container)).toEqual([]);

    await click(add(container, 'Lesson One'));
    await click(add(container, 'Lesson Two'));

    expect(offLines(container)).toEqual(['Tự chuyển video đang tắt.Bật']);
    expect((await storage.getIndex()).settings.autoNext).toBe(false);
    await click(button(container, 'Bật Tự chuyển video'));
    expect((await storage.getIndex()).settings.autoNext).toBe(true);
    expect(offLines(container)).toEqual([]);
    expect(said(container)).toBe('Đã bật Tự chuyển video.');
    expect(document.activeElement).toBe(remove(container, 'Lesson One'));
  });

  it('drops the line when nothing is queued any more', async () => {
    const { container } = await home(createPlayQueue(), { autoNext: false });

    await click(add(container, 'Lesson One'));
    await click(remove(container, 'Lesson One'));

    expect(offLines(container)).toEqual([]);
  });

  it('has no line while it is on', async () => {
    const { container } = await home();
    await click(add(container, 'Lesson One'));

    expect(offLines(container)).toEqual([]);
  });
});

describe('the app', () => {
  it('hands what Home queued to the Player', async () => {
    youtube();
    const storage = memoryStorage();
    const container = await render(createElement(AppShell, { storage }));
    await typeAndSubmit(container, 'lessons');
    await click(add(container, 'Lesson Two'));
    await click(button(container, 'Mở Lesson One'));
    await settle();

    expect(byText(container, 'Player')).toBeUndefined();
    expect(player?.autoNext.queue.items().map((item) => item.title)).toEqual([
      'Lesson Two',
    ]);
  });
});
