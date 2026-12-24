// @vitest-environment happy-dom
/**
 * Playlist rows in Tiếp tục học and Gần đây (mobile spec §6.2, #253): the
 * kind in words, one tap back into the playlist, and the line shown when the
 * list cannot be loaded.
 */
import { createElement, type ReactNode } from 'react';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { StorageAreaLike } from '@riff/lib/storage';

const env = vi.hoisted(() => ({ area: null as unknown }));
vi.mock('@/platform/storage', () => ({
  get mobileStorageArea() {
    return env.area;
  },
}));
vi.mock('@/platform/vi-translation', () => ({
  clearViTranslationCacheForVideo: vi.fn(async () => undefined),
}));
const nativeFetchMock = vi.fn(async (..._args: unknown[]): Promise<unknown> => {
  throw new Error('no network in test');
});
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
  loadCaptions: vi.fn(async () => ({ ok: false, reason: 'fetch-failed' })),
}));
type PlayerProbe = {
  videoId: string;
  source?: unknown;
  notice?: (slot: { hold: boolean; refocus: () => void }) => ReactNode;
  onBack: () => void;
};
let player: PlayerProbe | null = null;
vi.mock('@/screens/Player', () => ({
  PlayerScreen: (props: PlayerProbe) => {
    player = props;
    const slot = { hold: false, refocus: () => undefined };
    return createElement('main', null, props.notice?.(slot));
  },
}));

import { AppShell } from '@/app/AppShell';
import { prepareUrlOpen, saveActiveSegment } from '@/state/library';
import type { PlaylistOpen } from '@/state/playlist-recents';
import { createBrowseMemory } from '@/state/browse';
import { getWatchOnly } from '@/state/watch-only';

import {
  alertText,
  button,
  byText,
  click,
  held,
  memoryArea,
  memoryStorage,
  ok,
  render,
  renderHome,
  status,
  typeAndSubmit,
  unmountAll,
} from './home-harness';
import { playlistReply, refusedReply, videoId } from './playlist-fixture';

const LIST = 'PL_daily_english';
let storage: ReturnType<typeof memoryStorage>;
let now = 1_000;
let list: () => unknown;

async function stored(name: string) {
  await storage.putVideo({
    videoId: videoId(name),
    title: `Video ${name}`,
    channel: 'A channel',
    durationMs: 600_000,
    thumbnailUrl: 'https://i.ytimg.com/x.jpg',
    transcript: {
      segments: Array.from({ length: 4 }, (_, index) => ({
        id: `seg_${index * 5000}`,
        startMs: index * 5000,
        endMs: index * 5000 + 4000,
        text: 'A sentence.',
      })),
      track: 'manual',
      format: 'srv3',
      lang: 'en',
      fetchedAt: Date.now(),
      parserVersion: (await import('@riff/lib/youtube')).PARSER_VERSION,
    },
  } as never);
}

async function open(name: string, playlist?: Partial<PlaylistOpen>) {
  now += 1_000;
  vi.setSystemTime(now);
  await stored(name);
  await prepareUrlOpen(
    storage,
    `https://youtu.be/${videoId(name)}`,
    undefined,
    undefined,
    playlist && {
      playlistId: LIST,
      title: 'Daily English',
      channel: 'Lauren',
      videoCount: 33,
      position: 5,
      ...playlist,
    },
  );
}

const rowLabel = `Mở playlist Daily English, Video 5/33: Video two`;
const notice = (container: HTMLElement) =>
  container.querySelector('[data-playlist-notice]');

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  env.area = memoryArea() as StorageAreaLike;
  storage = memoryStorage();
  player = null;
  list = () => ok(playlistReply(['one', 'two'], { count: '33 videos' }));
  nativeFetchMock.mockImplementation(async (url: unknown) => {
    if (!String(url).includes('/browse')) throw new Error('unexpected');
    return list();
  });
});

afterEach(async () => {
  await unmountAll();
  vi.useRealTimers();
  vi.clearAllMocks();
});

/** Tiếp tục học: the playlist at `two`. Gần đây: video `one`, video `two`. */
async function history() {
  await open('one');
  await open('two');
  await open('two', {});
  await saveActiveSegment(storage, videoId('two'), 'seg_10000');
}

const rows = (container: HTMLElement) =>
  [...container.querySelectorAll('button[aria-label^="Mở "]')];

describe('a playlist row while it opens', () => {
  const releaseList = async (hold: ReturnType<typeof held>) => {
    await act(async () => {
      hold.release(ok(playlistReply(['one', 'two'], { count: '33 videos' })));
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  };

  async function opening() {
    await history();
    const hold = held();
    list = hold.reply;
    const opened = vi.fn();
    const container = await renderHome(undefined, opened, storage);
    await click(button(container, rowLabel));
    return { container, hold, opened };
  }

  it('stays deleted, and nothing opens', async () => {
    const { container, hold, opened } = await opening();

    await click(button(container, 'Xoá playlist Daily English'));
    await click(byText(container, 'Xoá'));
    await releaseList(hold);

    expect(opened).not.toHaveBeenCalled();
    expect(container.querySelector('[aria-label^="Mở playlist"]')).toBeNull();
    expect(container.textContent).not.toContain('Đang mở…');
    // Other rows take taps again.
    expect(
      button(container, 'Mở video Video one')?.getAttribute('aria-disabled'),
    ).toBeNull();
  });

  it('opens nothing and records nothing once Home is left', async () => {
    const { hold, opened } = await opening();
    const before = await storage.getProgress(videoId('two'));

    await unmountAll();
    now += 60_000;
    vi.setSystemTime(now);
    await releaseList(hold);

    expect(opened).not.toHaveBeenCalled();
    expect(await storage.getProgress(videoId('two'))).toEqual(before);
  });

  it('asks and opens once on a double tap', async () => {
    const { container, hold, opened } = await opening();

    await click(button(container, rowLabel));
    await releaseList(hold);

    expect(nativeFetchMock).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenCalledTimes(1);
  });
});

describe('the recents', () => {
  it('say in words which row is a playlist and which a video', async () => {
    await history();
    const container = await renderHome(undefined, undefined, storage);

    const [continued, ...rest] = rows(container);
    expect(continued?.getAttribute('aria-label')).toBe(rowLabel);
    expect(rest.map((row) => row.getAttribute('aria-label'))).toEqual([
      'Mở video Video two',
      'Mở video Video one',
    ]);
    for (const [row, kind] of [
      [continued, 'Playlist'],
      [rest[0], 'Video'],
    ] as const) {
      const chip = row!.querySelector('[data-row-kind]')!;
      expect(chip.textContent).toBe(kind);
      // 11px at the base size, growing with the text.
      expect(chip.className).toContain('text-[0.6875rem]');
      expect(chip.getAttribute('aria-hidden')).toBeNull();
    }
    expect(continued!.textContent).toContain('Daily English');
    expect(continued!.textContent).toContain('Video two');
    expect(continued!.textContent).toContain('Video 5/33 · Câu 3/4 · Xem');
    expect(rest[0]!.textContent).toContain('Câu 3/4 · A channel');
    expect(nativeFetchMock).not.toHaveBeenCalled();
  });

  it('name a playlist known only by its link', async () => {
    await open('one', {
      title: '',
      channel: '',
      videoCount: null,
      position: null,
    });
    const container = await renderHome(undefined, undefined, storage);

    const row = rows(container)[0]!;
    expect(row.getAttribute('aria-label')).toBe(
      'Mở playlist YouTube: Video one',
    );
    expect(row.textContent).toContain('Playlist YouTube');
    expect(row.textContent).toContain('Câu 1/4');
    expect(row.textContent).not.toContain('Video 1/');
  });

  it('keep the row of a playlist whose video was deleted', async () => {
    await history();
    const container = await renderHome(undefined, undefined, storage);

    await click(button(container, 'Xoá Video two'));
    await click(byText(container, 'Xoá'));

    const row = button(container, rowLabel)!;
    expect(row.textContent).toContain('Video 5/33');
    expect(row.textContent).not.toContain('Câu');
    expect(row.textContent).not.toContain('0:00');
    expect(button(container, 'Mở video Video two')).toBeNull();
  });

  it('delete a playlist row after asking, and keep the videos', async () => {
    await history();
    const container = await renderHome(undefined, undefined, storage);

    await click(button(container, 'Xoá playlist Daily English'));
    expect(container.textContent).toContain(
      'Xoá playlist này? Tiến độ video vẫn giữ.',
    );
    await click(byText(container, 'Huỷ'));
    expect(button(container, rowLabel)).not.toBeNull();

    await click(button(container, 'Xoá playlist Daily English'));
    await click(byText(container, 'Xoá'));

    expect(button(container, rowLabel)).toBeNull();
    expect(button(container, 'Mở video Video two')).not.toBeNull();
    expect(await storage.getProgress(videoId('two'))).toMatchObject({
      activeSegmentId: 'seg_10000',
    });
  });
});

describe('a tap on a playlist row', () => {
  it('loads the list, then opens the video with its playlist', async () => {
    await history();
    const slow = held();
    list = () => slow.reply().then(ok);
    const onOpen = vi.fn();
    const container = await renderHome(undefined, onOpen as never, storage);

    await click(button(container, rowLabel));
    expect(status(container)).toBe('Đang mở…');
    expect(button(container, rowLabel)?.getAttribute('aria-busy')).toBe('true');
    expect(onOpen).not.toHaveBeenCalled();

    await act(async () =>
      slow.release(playlistReply(['one', 'two'], { count: '33 videos' })),
    );
    await click(container);

    expect(onOpen).toHaveBeenCalledWith(videoId('two'), 'watch', {
      kind: 'playlist',
      playlistId: LIST,
      title: 'Daily English',
      row: 2,
      linkIndex: null,
    });
    expect(nativeFetchMock).toHaveBeenCalledTimes(1);
  });

  it('says on the row when nothing can be opened', async () => {
    await history();
    const container = await renderHome(undefined, undefined, storage);
    await click(button(container, 'Xoá Video two'));
    await click(byText(container, 'Xoá'));
    list = () => {
      throw new Error('offline');
    };

    await click(button(container, rowLabel));

    expect(alertText(container)).toContain('Không tải được phụ đề');
  });

  it('opens the video and says the list did not load, with Thử lại', async () => {
    await history();
    let failing = true;
    list = () =>
      failing
        ? new Response('no', { status: 500 })
        : ok(playlistReply(['one', 'two'], { count: '34 videos' }));
    const container = await render(createElement(AppShell, { storage }));

    await click(button(container, rowLabel));

    expect(player?.videoId).toBe(videoId('two'));
    expect(notice(container)?.textContent).toContain('Chưa tải được playlist.');
    const retry = byText(container, 'Thử lại')!;
    expect(retry.className).toContain('min-h-11');

    await click(retry);
    expect(notice(container)).not.toBeNull();

    expect(player?.source).toMatchObject({ row: null });

    failing = false;
    await click(byText(container, 'Thử lại'));
    expect(notice(container)).toBeNull();
    // What the Player goes down from now knows the video's place.
    expect(player?.source).toMatchObject({
      kind: 'playlist',
      title: 'Daily English',
      row: 2,
    });

    await act(async () => player?.onBack());
    await click(container);
    expect(
      button(container, 'Mở playlist Daily English, Video 2/34: Video two'),
    ).not.toBeNull();
  });

  it('offers no retry for a private or removed playlist', async () => {
    await history();
    list = () => ok(refusedReply);
    const container = await render(createElement(AppShell, { storage }));

    await click(button(container, rowLabel));

    expect(notice(container)?.textContent).toBe(
      'Playlist này riêng tư hoặc không còn nữa.',
    );
  });
});

describe('opening from a playlist', () => {
  it('saves the row from the playlist view', async () => {
    await stored('one');
    nativeFetchMock.mockImplementation(async (url: unknown) =>
      String(url).includes('/browse')
        ? ok(playlistReply(['zero', 'one'], { count: '33 videos' }))
        : ok({ contents: [] }),
    );
    const memory = createBrowseMemory();
    const container = await renderHome(memory, undefined, storage);
    await typeAndSubmit(
      container,
      `https://www.youtube.com/playlist?list=${LIST}`,
    );
    await click(button(container, 'Mở Video one'));
    await unmountAll();

    const again = await renderHome(undefined, undefined, storage);

    expect(rows(again).map((row) => row.getAttribute('aria-label'))).toEqual([
      'Mở playlist Daily English, Video 2/33: Video one',
    ]);
  });

  it("keeps the channel of a row that shares the playlist's", async () => {
    nativeFetchMock.mockImplementation(async (url: unknown) =>
      String(url).includes('/browse')
        ? ok(playlistReply(['one'], { rowChannel: 'Lauren' }))
        : ok({ contents: [] }),
    );
    const container = await renderHome(undefined, undefined, storage);
    await typeAndSubmit(
      container,
      `https://www.youtube.com/playlist?list=${LIST}`,
    );
    // The header names the owner, so the row does not repeat it.
    const row = button(container, 'Mở Video one')!;
    expect(row.textContent).not.toContain('Lauren');

    // Captions that do not load: the row is all that is known of the video.
    await click(row);

    const kept = await getWatchOnly(env.area as StorageAreaLike, videoId('one'));
    expect(kept?.channel).toBe('Lauren');
  });

  it('saves the row from a video link that names a playlist', async () => {
    await stored('one');
    const container = await renderHome(undefined, undefined, storage);

    await typeAndSubmit(
      container,
      `https://www.youtube.com/watch?v=${videoId('one')}&list=${LIST}&index=4`,
    );
    await unmountAll();
    const again = await renderHome(undefined, undefined, storage);

    expect(rows(again).map((row) => row.getAttribute('aria-label'))).toEqual([
      'Mở playlist YouTube, Video 4: Video one',
    ]);
    // Only the video link was opened: nothing asked about the list.
    expect(nativeFetchMock).not.toHaveBeenCalled();
  });
});
