// @vitest-environment happy-dom
/**
 * The queue on Home (mobile spec §6.3): **Thêm vào hàng chờ** on a result row
 * lines a video up, never opens it and sends nothing; the bar over the tabs
 * shows the queue and plays it.
 */
import type { PracticeMode } from '@riff/lib/modes';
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
const loadCaptionsMock = vi.fn(
  async (): Promise<unknown> => ({ ok: true, cached: false }),
);
vi.mock('@/platform/captions', () => ({
  loadCaptions: () => loadCaptionsMock(),
}));
type PlayerProbe = {
  autoNext: AutoNextSession;
  videoId: string;
  mode: PracticeMode;
  onModeChange: (mode: PracticeMode) => void;
  onAdvance: (
    videoId: string,
    source?: undefined,
    mode?: PracticeMode,
  ) => void;
};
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
  button(container, `Thêm vào hàng chờ: ${title}`);
const remove = (container: HTMLElement, title: string) =>
  button(container, `Bỏ khỏi hàng chờ: ${title}`);
const ids = (queue: PlayQueue) => queue.items().map((item) => item.videoId);
const bar = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-home-queue]');
const sheet = () => document.querySelector<HTMLElement>('[role="dialog"]');
const barList = (container: HTMLElement) =>
  bar(container)?.querySelector<HTMLButtonElement>('[data-home-queue-list]');
const barPlay = (container: HTMLElement) =>
  button(container, 'Phát video đầu hàng chờ');
const search = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('input')!;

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
    expect(said(container)).toBe('Đã thêm “Lesson One” vào hàng chờ.');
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
    // A check, without an order number.
    expect(control.textContent).toBe('');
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
      container.querySelectorAll('button[aria-label^="Thêm vào hàng chờ: "]'),
    ).toHaveLength(rows.length);
  });
});

describe('the bar over the tabs', () => {
  it('is there only while something is queued', async () => {
    const { container } = await home(createPlayQueue(), { autoNext: false });
    expect(bar(container)).toBeNull();

    await click(add(container, 'Lesson One'));
    await click(add(container, 'Lesson Two'));

    expect(barList(container)?.textContent).toBe('Hàng chờ · 2');
    expect(barPlay(container)?.textContent).toContain('Phát');
    // No switch line: the queue plays by itself either way.
    expect(container.textContent).not.toContain('Tự chuyển video');
    // The list keeps room under its last row.
    expect(container.querySelector('main')?.className).toContain('+4rem)]');
    await click(remove(container, 'Lesson One'));
    await click(remove(container, 'Lesson Two'));
    expect(bar(container)).toBeNull();
    expect(container.querySelector('main')?.className).not.toContain('+4rem');
  });

  it('is out of the way while the search field has the focus', async () => {
    const { container } = await home();
    await click(add(container, 'Lesson One'));

    await act(async () => search(container).focus());
    expect(bar(container)).toBeNull();

    await act(async () => search(container).blur());
    expect(bar(container)).toBeTruthy();
  });

  it('opens the head in Xem with Phát', async () => {
    const { container, queue, onOpenPlayer } = await home();
    await click(add(container, 'Lesson Two'));
    await click(add(container, 'Lesson One'));
    expect(onOpenPlayer).not.toHaveBeenCalled();

    await click(barPlay(container));

    expect(onOpenPlayer).toHaveBeenCalledExactlyOnceWith(
      'def456XYZ-_',
      'watch',
      { kind: 'queue' },
    );
    expect(ids(queue)).toEqual(['abc123XYZ-_']);
  });

  it('opens a sheet with the queue only', async () => {
    const { container, queue, onOpenPlayer } = await home();
    await click(add(container, 'Lesson Two'));
    await click(add(container, 'Lesson One'));

    await click(barList(container));

    expect(sheet()?.textContent).toContain('Hàng chờ · 2');
    expect(sheet()?.querySelector('[data-sheet-list]')).toBeNull();
    expect(sheet()?.querySelector('[role="switch"]')).toBeNull();
    // A tapped row plays now and leaves the others.
    await click(button(document.body, 'Phát ngay: Lesson One'));
    expect(onOpenPlayer).toHaveBeenCalledWith('abc123XYZ-_', 'watch', {
      kind: 'queue',
    });
    expect(ids(queue)).toEqual(['def456XYZ-_']);
    // After the sheet's way out.
    for (let i = 0; i < 100 && sheet(); i += 1) {
      await act(async () => new Promise((done) => setTimeout(done, 20)));
    }
    expect(sheet()).toBeNull();
  });

  it('keeps the sheet, saying so, when the queue is emptied there', async () => {
    const { container } = await home();
    await click(add(container, 'Lesson One'));
    await click(barList(container));

    await click(
      sheet()?.querySelector<HTMLElement>(
        'button[aria-label="Bỏ khỏi hàng chờ: Lesson One"]',
      ),
    );

    expect(sheet()?.textContent).toContain('Hàng chờ trống.');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Đóng');
    expect(bar(container)).toBeNull();
  });

  it('has Xoá hết on the title line, asking once', async () => {
    const { container, queue } = await home();
    await click(add(container, 'Lesson One'));
    await click(barList(container));
    const header = () =>
      sheet()!.querySelector<HTMLElement>('[data-sheet-header]')!;
    const inSheet = (name: string) =>
      [...sheet()!.querySelectorAll('button')].find(
        (node) => (node.getAttribute('aria-label') ?? node.textContent) === name,
      );
    expect(header().textContent).toContain('Xoá hết');

    await click(inSheet('Xoá hết'));

    expect(sheet()?.textContent).toContain('Xoá hết hàng chờ?');
    expect(header().textContent).not.toContain('Xoá hết');
    expect(document.activeElement?.textContent).toBe('Giữ lại');
    await click(inSheet('Giữ lại'));
    expect(document.activeElement).toBe(inSheet('Xoá hết'));
    expect(header().contains(document.activeElement)).toBe(true);

    await click(inSheet('Xoá hết'));
    await click(inSheet('Xác nhận xoá hết hàng chờ'));

    expect(ids(queue)).toEqual([]);
    expect(sheet()?.textContent).toContain('Hàng chờ trống.');
    expect(header().textContent).not.toContain('Xoá hết');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Đóng');
  });

  it('says when the head cannot be played, and keeps it', async () => {
    loadCaptionsMock.mockResolvedValueOnce({
      ok: false,
      reason: 'login-required',
    });
    const { container, queue, onOpenPlayer } = await home();
    await click(add(container, 'Lesson One'));

    await click(barPlay(container));

    expect(onOpenPlayer).not.toHaveBeenCalled();
    expect(ids(queue)).toEqual(['abc123XYZ-_']);
    expect(bar(container)?.querySelector('[role="alert"]')?.textContent).toBe(
      'Video này cần đăng nhập để mở phụ đề.',
    );
    // The reason goes with its video.
    await click(add(container, 'Lesson Two'));
    await click(remove(container, 'Lesson One'));
    expect(bar(container)?.querySelector('[role="alert"]')).toBeNull();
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

  it('keeps the mode the bar under the video was tapped in', async () => {
    youtube();
    const container = await render(
      createElement(AppShell, { storage: memoryStorage() }),
    );
    await typeAndSubmit(container, 'lessons');
    await click(button(container, 'Mở Lesson One'));
    await settle();
    await act(async () => player!.onModeChange('dictation'));

    await act(async () =>
      player!.onAdvance('def456XYZ-_', undefined, 'dictation'),
    );

    expect([player?.videoId, player?.mode]).toEqual([
      'def456XYZ-_',
      'dictation',
    ]);
    // Auto-next names no mode, and only moves a video being watched.
    await act(async () => player!.onAdvance('abc123XYZ-_'));
    expect(player?.videoId).toBe('def456XYZ-_');
  });
});
