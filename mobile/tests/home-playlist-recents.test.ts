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

const resume = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>('[data-resume] button')!;
const pinned = (container: HTMLElement) =>
  container.querySelector('[data-resume]')?.textContent ?? '';
const current = (container: HTMLElement) =>
  [...container.querySelectorAll('[aria-current="true"]')];

const reply = () => playlistReply(['one', 'two'], { count: '33 videos' });

const release = async (hold: ReturnType<typeof held>, body = reply()) => {
  await act(async () => {
    hold.release(body);
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
};

/** A list reply the test lets go of. */
function slowList() {
  const hold = held();
  list = () => hold.reply().then(ok);
  return hold;
}

/** The playlist view, opened from its row in the recents. */
async function inList(memory = createBrowseMemory()) {
  const opened = vi.fn();
  const container = await renderHome(memory, opened as never, storage);
  await click(button(container, rowLabel));
  return { container, opened };
}

const source = {
  kind: 'playlist',
  playlistId: LIST,
  title: 'Daily English',
  row: 2,
  linkIndex: null,
};

describe('a tap on a playlist row', () => {
  it('opens its list, with the saved place on top from the first moment', async () => {
    await history();
    const slow = slowList();
    const { container, opened } = await inList();

    // From what is stored, before the list has answered.
    expect(resume(container).textContent).toBe('Học tiếp video 5');
    expect(pinned(container)).toContain('Câu 3/4 · Xem');
    expect(container.querySelector('[data-resume]')?.className).toContain(
      'sticky',
    );
    expect(container.textContent).toContain('Đang tải playlist…');

    await release(slow);

    // The list knows where the video is now.
    expect(resume(container).textContent).toBe('Học tiếp video 2');
    expect(opened).not.toHaveBeenCalled();
    expect(nativeFetchMock).toHaveBeenCalledTimes(1);
  });

  it('marks the video the learner is on in words', async () => {
    await history();
    const { container } = await inList();

    expect(current(container).map((row) => row.getAttribute('aria-label')))
      .toEqual(['Mở Video two']);
    const row = current(container)[0]!;
    expect(row.textContent).toContain('Đang học');
    expect(
      document.getElementById(row.getAttribute('aria-describedby') ?? '')
        ?.textContent,
    ).toBe('Đang học');
  });

  it('scrolls that row below the stuck part', async () => {
    await history();
    const slow = slowList();
    const { container } = await inList();
    const main = container.querySelector('main')!;
    const box = (top: number, height: number) =>
      ({ top, bottom: top + height, height }) as DOMRect;
    const measure = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this === main) return box(0, 600);
        if (this.matches('[data-resume]')) return box(0, 80);
        return this.querySelector('[aria-current="true"]')
          ? box(900, 80)
          : box(100, 80);
      });

    await release(slow);

    expect(main.scrollTop).toBe(900 - 80 - 8);
    measure.mockRestore();
  });

  it('reads no further page to find the video', async () => {
    await history();
    list = () => ok(playlistReply(['one'], { next: 'page2' }));
    const { container } = await inList();

    expect(current(container)).toEqual([]);
    expect(resume(container).textContent).toBe('Học tiếp video 5');
    expect(nativeFetchMock).toHaveBeenCalledTimes(1);
  });

  it('goes back to the row, with its focus and scroll place', async () => {
    await history();
    await open('two');
    const opened = vi.fn();
    const container = await renderHome(undefined, opened as never, storage);
    const main = container.querySelector('main')!;
    main.scrollTop = 120;

    await click(button(container, rowLabel));
    expect(main.scrollTop).toBe(0);
    main.scrollTop = 400;
    await click(button(container, 'Quay lại'));

    expect(main.scrollTop).toBe(120);
    expect(document.activeElement).toBe(button(container, rowLabel));
  });

  it('shows no button for a playlist the learner has not studied', async () => {
    const container = await renderHome(undefined, undefined, storage);

    await typeAndSubmit(
      container,
      `https://www.youtube.com/playlist?list=${LIST}`,
    );

    expect(container.querySelector('[data-resume]')).toBeNull();
    expect(current(container)).toEqual([]);
  });

  it('shows the button for a studied playlist however it was reached', async () => {
    await history();
    const container = await renderHome(undefined, undefined, storage);

    await typeAndSubmit(
      container,
      `https://www.youtube.com/playlist?list=${LIST}`,
    );

    expect(resume(container).textContent).toBe('Học tiếp video 2');
    expect(current(container)).toHaveLength(1);
  });
});

describe('Học tiếp', () => {
  it('opens the saved video with its playlist, on the list already read', async () => {
    await history();
    const { container, opened } = await inList();

    await click(resume(container));

    expect(opened).toHaveBeenCalledWith(videoId('two'), 'watch', source);
    expect(nativeFetchMock).toHaveBeenCalledTimes(1);
  });

  it('loads the list first when it has not answered yet, and opens once', async () => {
    await history();
    const slow = slowList();
    const { container, opened } = await inList();

    await click(resume(container));
    await click(resume(container));
    expect(status(container)).toBe('Đang mở…');
    expect(resume(container).getAttribute('aria-busy')).toBe('true');
    expect(opened).not.toHaveBeenCalled();
    await release(slow);
    await click(container);

    expect(opened).toHaveBeenCalledExactlyOnceWith(
      videoId('two'),
      'watch',
      source,
    );
    // The view's own request, and one for the tap.
    expect(nativeFetchMock).toHaveBeenCalledTimes(2);
  });

  it('opens nothing and records nothing once Home is left', async () => {
    await history();
    const slow = slowList();
    const { container, opened } = await inList();
    await click(resume(container));
    const before = await storage.getProgress(videoId('two'));

    await unmountAll();
    now += 60_000;
    vi.setSystemTime(now);
    await release(slow);

    expect(opened).not.toHaveBeenCalled();
    expect(await storage.getProgress(videoId('two'))).toEqual(before);
  });

  it('is given up by going back', async () => {
    await history();
    const slow = slowList();
    const { container, opened } = await inList();
    await click(resume(container));

    await click(button(container, 'Quay lại'));
    await release(slow);

    expect(opened).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain('Đang mở…');
    expect(
      button(container, rowLabel)?.getAttribute('aria-disabled'),
    ).toBeNull();
  });

  it('opens the video that took the place of a removed one', async () => {
    await open('one');
    await open('gone', { position: 2 });
    const opened = vi.fn();
    const container = await renderHome(undefined, opened as never, storage);
    await click(
      button(container, 'Mở playlist Daily English, Video 2/33: Video gone'),
    );

    await click(resume(container));

    expect(opened).toHaveBeenCalledWith(videoId('two'), 'watch', source);
  });

  it('says so when nothing can be opened', async () => {
    await history();
    const container = await renderHome(undefined, undefined, storage);
    await click(button(container, 'Xoá Video two'));
    await click(byText(container, 'Xoá'));
    list = () => {
      throw new Error('offline');
    };

    await click(button(container, rowLabel));
    // The place in a deleted video is not known.
    expect(pinned(container)).not.toContain('Câu');
    await click(resume(container));

    expect(
      container.querySelector('[data-resume] [role="alert"]')?.textContent,
    ).toContain('Không tải được phụ đề');
  });

  it('still opens the video when the list cannot load, with Thử lại', async () => {
    await history();
    let failing = true;
    list = () =>
      failing
        ? new Response('no', { status: 500 })
        : ok(playlistReply(['one', 'two'], { count: '34 videos' }));
    const container = await render(createElement(AppShell, { storage }));

    await click(button(container, rowLabel));
    expect(resume(container).textContent).toBe('Học tiếp video 5');
    await click(resume(container));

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
    expect(player?.source).toMatchObject(source);

    await act(async () => player?.onBack());
    await click(container);
    // Home shows the list the video was opened from.
    expect(resume(container)).not.toBeNull();
  });

  it('offers no retry for a private or removed playlist', async () => {
    await history();
    list = () => ok(refusedReply);
    const container = await render(createElement(AppShell, { storage }));

    await click(button(container, rowLabel));
    await click(resume(container));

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
