// @vitest-environment happy-dom
/**
 * **Tự chuyển video** in the Player (mobile spec §6.3): at the video's own
 * end in Xem, the end card, then the next video in the same player.
 */
import { readFileSync } from 'node:fs';
import { createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PracticeMode } from '@riff/lib/modes';
import {
  createRiffStorage,
  type StorageAreaLike,
  type VideoRecord,
} from '@riff/lib/storage';
import { PARSER_VERSION } from '@riff/lib/youtube';

import { createPlayerAdapter, type PlayerDriver } from '@/platform/player';
import { forgetChannels } from '@/state/channel-ids';
import { listRecents, saveActiveSegment } from '@/state/library';
import {
  createAutoNextSession,
  rememberView,
  type AutoNextSession,
} from '@/state/next-video';
import { recordPlaylistOpen } from '@/state/playlist-recents';
import type { VideoSource } from '@/state/video-source';
import { getWatchOnly, putWatchOnly } from '@/state/watch-only';

import { nextPageReply, playlistReply } from './playlist-fixture';

const env = vi.hoisted(() => ({
  area: null as unknown,
  driver: null as unknown,
  mounts: 0,
  background: new Set<() => void>(),
  stopListener: null as null | (() => void),
  mic: 'prompt',
  service: [] as string[],
  /** The app's clock for **Hẹn giờ tắt**: what it is set to, and its ring. */
  clock: [] as Array<number | 'off'>,
  ring: null as null | (() => void),
  states: new Set<(isActive: boolean) => void>(),
  nativeFetch: null as unknown as (url: unknown) => Promise<Response>,
  /** The lists scrolled to their playing row. */
  scrolled: [] as HTMLElement[],
  loadCaptions: null as unknown as (
    videoId: string,
    deps: {
      getVideo?: (id: string) => Promise<unknown>;
      putVideo?: (video: unknown) => Promise<void>;
    },
  ) => Promise<unknown>,
}));

vi.mock('@/screens/scroll-to-row', () => ({
  scrollToCurrentRow: (list: HTMLElement) => env.scrolled.push(list),
}));
vi.mock('@/platform/youtube-player', () => ({
  YouTubeMountError: class extends Error {},
  mountYouTubePlayer: async () => {
    env.mounts += 1;
    return createPlayerAdapter(env.driver as PlayerDriver);
  },
}));
vi.mock('@/platform/captions', () => ({
  loadCaptions: (videoId: string, deps: never) =>
    env.loadCaptions(videoId, deps),
}));
vi.mock('@/platform/native-http', () => ({
  nativeFetch: (url: unknown) => env.nativeFetch(url),
}));
vi.mock('@/platform/storage', () => ({
  get mobileStorageArea() {
    return env.area;
  },
}));
vi.mock('@/platform/vi-translation', () => ({
  loadViTrack: async () => ({ ok: false, reason: 'fetch-failed' }),
  clearViTranslationCacheForVideo: async () => true,
}));
vi.mock('@/platform/app-lifecycle', () => ({
  platformName: () => 'web',
  onAppStateChange: (handler: (isActive: boolean) => void) => {
    env.states.add(handler);
    return () => env.states.delete(handler);
  },
  onAppBackground: (handler: () => void) => {
    env.background.add(handler);
    return () => env.background.delete(handler);
  },
}));
vi.mock('@/platform/background-audio', () => ({
  startBackgroundAudio: async (title: string) => {
    env.service.push(`start ${title}`);
  },
  stopBackgroundAudio: async () => {
    env.service.push('stop');
  },
  setBackgroundAudioHold: async (on: boolean) => {
    env.service.push(on ? 'hold' : 'release');
  },
  setBackgroundAudioDeadline: async (at: number) => {
    env.clock.push(at);
  },
  clearBackgroundAudioDeadline: async () => {
    env.clock.push('off');
  },
  addBackgroundAudioDeadlineListener: async (listener: () => void) => {
    env.ring = listener;
    return { remove: async () => undefined };
  },
  addBackgroundAudioStopListener: async (listener: () => void) => {
    env.stopListener = listener;
    return { remove: async () => undefined };
  },
}));
// A take waits for the microphone permission for ever, unless a test says.
vi.mock('@/platform/mic-permission', () => ({
  checkMicPermission: async () => env.mic,
  requestMicPermission: () =>
    env.mic === 'granted'
      ? Promise.resolve('granted')
      : new Promise(() => undefined),
}));
vi.mock('@/platform/system-bars', () => ({
  setSystemBarsHidden: async () => undefined,
  setSystemBarsStyle: async () => undefined,
}));

import { PlayerScreen } from '@/screens/Player';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const id = (name: string) => name.padEnd(11, '_');
const A = id('a');
const B = id('b');
const C = id('c');
const D = id('d');
const E = id('e');
const CHANNEL = 'UC' + 'c'.repeat(22);
const LIST = 'PL' + 'p'.repeat(16);
const DURATION_MS = 300_000;

function record(videoId: string, extra: Partial<VideoRecord> = {}): VideoRecord {
  const name = videoId.replace(/_+$/, '').toUpperCase();
  return {
    videoId,
    title: `Video ${name}`,
    channel: 'Lauren',
    durationMs: DURATION_MS,
    thumbnailUrl: '',
    transcript: {
      segments: [
        { id: 'seg_0', startMs: 0, endMs: 5_000, text: 'the first one' },
        { id: 'seg_5000', startMs: 5_000, endMs: 10_000, text: 'the second' },
        {
          id: 'seg_290000',
          startMs: 290_000,
          endMs: DURATION_MS,
          text: 'the very last one',
        },
      ],
      track: 'asr',
      format: 'srv3',
      lang: 'en',
      fetchedAt: Date.now(),
      parserVersion: PARSER_VERSION,
    },
    ...extra,
  };
}

/** A YouTube player that moves only when a test says so. */
function fakeDriver() {
  const media = { time: 0, state: 2, duration: DURATION_MS / 1000 };
  const states = new Set<(state: number) => void>();
  const errors = new Set<(code: number) => void>();
  const loads: Array<[string, number]> = [];
  /** Those taken without being played. */
  const cued: string[] = [];
  /** What happens while the next video is still on its way in. */
  const onLoad: { run?: () => void } = {};
  /** An event ahead of the state the player still reports, as a real one. */
  const emitAhead = (state: number) => {
    for (const cb of [...states]) cb(state);
  };
  const emit = (state: number) => {
    media.state = state;
    emitAhead(state);
  };
  const driver: PlayerDriver = {
    // A video still loading does not play or pause the moment it is asked to.
    play: () => {
      if (media.state !== -1) emit(1);
    },
    pause: () => {
      if (media.state !== -1) emit(2);
    },
    seekTo: (seconds) => {
      media.time = seconds;
    },
    load: (videoId, startSeconds, play = true) => {
      loads.push([videoId, startSeconds]);
      if (!play) cued.push(videoId);
      Object.assign(media, {
        time: startSeconds,
        state: -1,
        duration: DURATION_MS / 1000,
      });
      onLoad.run?.();
    },
    getCurrentTime: () => media.time,
    getDuration: () => media.duration,
    getPlayerState: () => media.state,
    setPlaybackRate: () => undefined,
    subscribeState: (cb) => {
      states.add(cb);
      return () => states.delete(cb);
    },
    subscribeError: (cb) => {
      errors.add(cb);
      return () => errors.delete(cb);
    },
    destroy: () => undefined,
  };
  return {
    driver,
    media,
    loads,
    cued,
    onLoad,
    emit,
    emitAhead,
    fail: (code: number) => {
      for (const cb of [...errors]) cb(code);
    },
  };
}

function memoryArea(): StorageAreaLike {
  const data = new Map<string, unknown>();
  return {
    get: async (keys) => {
      const wanted =
        keys === null || keys === undefined
          ? [...data.keys()]
          : Array.isArray(keys)
            ? keys
            : typeof keys === 'string'
              ? [keys]
              : Object.keys(keys);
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

type Route = {
  videoId: string;
  source?: VideoSource;
  mode: PracticeMode;
};

let root: Root | null = null;
let container: HTMLDivElement;
let storage: ReturnType<typeof createRiffStorage>;
let player: ReturnType<typeof fakeDriver>;
let session: AutoNextSession;
let route: Route;
let setRoute: (change: (route: Route) => Route) => void;
/** What YouTube knows: what a captions request answers with. */
let catalog: Map<string, VideoRecord>;
let captionsAsked: string[];
let listsAsked: string[];
let shellFocus = false;
let replies: Map<string, unknown>;

/** The app shell's part: the route, and where the next video goes. */
function Shell() {
  const [current, set] = useState(route);
  route = current;
  setRoute = set as typeof setRoute;
  return createElement(PlayerScreen, {
    storage,
    videoId: current.videoId,
    source: current.source,
    mode: current.mode,
    autoNext: session,
    onAdvance: (videoId: string, source?: VideoSource, mode?: PracticeMode) =>
      set((previous) => ({
        videoId,
        source,
        mode: mode ?? previous.mode,
      })),
    game: {
      enabled: false,
      profile: null,
      play: null,
      reward: null,
      scripture: null,
      armedSkill: null,
      onChecked: vi.fn(),
    },
    focus: shellFocus,
    onFocusChange: vi.fn(),
    onBack: vi.fn(),
    onModeChange: (mode: PracticeMode) =>
      set((previous) => ({ ...previous, mode })),
  } as never);
}

/** Small steps, so effects (and the timers they set) run as time passes. */
async function advance(ms: number) {
  for (let left = ms; left > 0; left -= 50) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(left, 50));
    });
  }
}

async function settle() {
  await advance(200);
}

const button = (text: string) =>
  [...document.querySelectorAll('button')].find(
    (node) =>
      node.textContent?.trim() === text ||
      node.getAttribute('aria-label') === text,
  );

async function tap(node: Element | null | undefined) {
  expect(node).toBeTruthy();
  await act(async () => {
    (node as HTMLButtonElement).click();
  });
  await settle();
}

const card = () => document.querySelector('[data-up-next]');
const stopLine = () =>
  document.querySelector('[data-auto-next-message]')?.textContent ?? null;

async function emit(state: number) {
  await act(async () => {
    player.emit(state);
  });
  await settle();
}

/** The video plays from its start to its end. */
async function playToEnd() {
  player.media.time = 1;
  await emit(1);
  await advance(1_200);
  player.media.time = player.media.duration;
  await emit(0);
}

async function open(start: Partial<Route> = {}) {
  route = {
    videoId: A,
    source: { kind: 'channel', channelId: CHANNEL, name: 'Lauren', row: 1 },
    mode: 'watch',
    ...start,
  };
  await act(async () => {
    root?.render(createElement(Shell));
  });
  await settle();
}

async function leave() {
  await act(async () => {
    root?.unmount();
  });
  root = null;
}

function listed(names: string[]) {
  // In place of what was there: a shorter view would be turned down.
  session.lists.clear();
  rememberView(session, {
    kind: 'channel',
    channel: {
      channelId: CHANNEL,
      name: 'Lauren',
      handle: '',
      subscribersText: '',
      avatarUrl: '',
    },
    status: 'ready',
    more: 'idle',
    continuation: null,
    videos: names.map((videoId) => ({
      videoId,
      title: `Video ${videoId.replace(/_+$/, '').toUpperCase()}`,
      channel: '',
      durationText: '5:00',
      thumbnailUrl: '',
    })),
  });
}

beforeEach(async () => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'Date',
      'performance',
      'requestAnimationFrame',
      'cancelAnimationFrame',
    ],
  });
  Element.prototype.scrollIntoView = () => undefined;
  forgetChannels();
  env.mounts = 0;
  env.background.clear();
  env.stopListener = null;
  env.mic = 'prompt';
  env.service = [];
  env.clock = [];
  env.ring = null;
  env.states.clear();
  env.area = memoryArea();
  storage = createRiffStorage(env.area as StorageAreaLike);
  player = fakeDriver();
  env.driver = player.driver;
  catalog = new Map([A, B, C, D, E].map((videoId) => [videoId, record(videoId)]));
  captionsAsked = [];
  listsAsked = [];
  replies = new Map();
  env.loadCaptions = async (videoId, deps) => {
    const stored = await deps.getVideo?.(videoId);
    if (stored) return { ok: true, video: stored, cached: true };
    captionsAsked.push(videoId);
    const video = catalog.get(videoId);
    if (!video) return { ok: false, reason: 'login-required' };
    await deps.putVideo?.(video);
    return { ok: true, video, cached: false };
  };
  env.nativeFetch = async (url) => {
    listsAsked.push(String(url));
    // One reply per test: its list, or the player reply it asks about.
    const reply = [...replies.values()][0];
    return reply === undefined
      ? new Response('{}', { status: 500 })
      : new Response(JSON.stringify(reply), { status: 200 });
  };
  session = createAutoNextSession();
  shellFocus = false;
  listed([A, B, C, D, E]);
  await storage.putVideo(record(A));
  await storage.updateSettings({ autoNext: true });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  if (root !== null) await leave();
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the end of a video in Xem', () => {
  it('shows the next one and plays it in the same player after 5 s', async () => {
    await open();
    await playToEnd();

    expect(card()?.textContent).toContain('Video B');
    expect(card()?.textContent).toContain('Phát sau 5 giây');
    // The centre play button gives way to the card.
    expect(button('Phát video')).toBeUndefined();

    await advance(2_000);
    expect(card()?.textContent).toContain('Phát sau 3 giây');
    await advance(2_300);
    expect(player.loads).toEqual([]);
    await advance(1_000);

    expect(player.loads).toEqual([[B, 0]]);
    expect(route.videoId).toBe(B);
    expect(route.source).toEqual({
      kind: 'channel',
      channelId: CHANNEL,
      name: 'Lauren',
      row: 2,
    });
    expect(env.mounts).toBe(1);
    expect(captionsAsked).toEqual([B]);
    expect(card()).toBeNull();
    expect(document.querySelector('h1')?.textContent).toBe('Video B');
  });

  it('is announced once, not every second', async () => {
    await open();
    await playToEnd();
    const status = () =>
      document.querySelector('[data-up-next-announcement]');

    const said = status()?.textContent;
    expect(said).toBe('Tiếp theo: Video B. Tự phát sau 5 giây.');
    expect(status()?.getAttribute('role')).toBe('status');
    await advance(3_000);
    expect(status()?.textContent).toBe(said);
  });

  it('is seen when the event runs ahead of the cached state', async () => {
    await open();
    player.media.time = 1;
    await emit(1);
    await advance(1_200);
    player.media.time = player.media.duration;
    // The player still answers "playing" while it reports the end.
    await act(async () => {
      player.emitAhead(0);
    });
    await settle();

    expect(card()?.textContent).toContain('Video B');
  });

  it('plays it at once on Phát ngay', async () => {
    await open();
    await playToEnd();

    await tap(button('Phát ngay'));

    expect(player.loads).toEqual([[B, 0]]);
  });

  it('starts the next one at its saved sentence and keeps the last one saved', async () => {
    await storage.putVideo(record(B));
    storage.enqueueProgress(B, {
      activeSegmentId: 'seg_5000',
      loopMarks: [],
      riffState: {},
      lastOpenedAt: 1,
    });
    await storage.flush();
    await open();
    player.media.time = 295;
    await emit(1);
    await advance(400);
    player.media.time = 300;
    await emit(0);

    await advance(5_300);

    expect(player.loads).toEqual([[B, 5]]);
    expect((await storage.getProgress(A))?.activeSegmentId).toBe('seg_290000');
    expect((await storage.getProgress(B))?.activeSegmentId).toBe('seg_5000');
  });

  it('keeps the place of a video without sentences with that video', async () => {
    await putWatchOnly(env.area as StorageAreaLike, {
      videoId: E,
      title: 'Video E',
      channel: 'Lauren',
      durationMs: DURATION_MS,
      thumbnailUrl: '',
      captionGap: 'no-captions',
      lastOpenedAt: 1,
      checkedAt: Date.now(),
    });
    listed([E, B]);
    await open({ videoId: E });
    await playToEnd();
    await advance(5_300);
    player.media.time = 0;
    await emit(1);

    // B at 0 is playing: its clock went nowhere near E's place.
    expect((await getWatchOnly(env.area as StorageAreaLike, E))?.positionMs).toBe(
      DURATION_MS,
    );
  });

  it('moves a playlist row on to the next video', async () => {
    replies.set('list', playlistReply(['a', 'b'], { count: '2 videos' }));
    await open({
      source: {
        kind: 'playlist',
        playlistId: LIST,
        title: null,
        row: 1,
        linkIndex: null,
      },
    });
    await playToEnd();
    await advance(5_300);

    const rows = await listRecents(storage);
    expect(rows.find((row) => row.playlist)?.playlist).toMatchObject({
      playlistId: LIST,
      title: 'Daily English',
      videoId: B,
      position: 2,
      videoCount: 2,
    });
    await emit(1);
    player.media.time = 300;
    await emit(0);
    expect(card()).toBeNull();
    expect(stopLine()).toBe('Đã hết playlist.');
    expect(listsAsked).toHaveLength(1);
  });

  it('goes on to the one after when the next one ends', async () => {
    await open();
    await playToEnd();
    await advance(5_300);
    await playToEnd();
    await advance(5_300);

    expect(player.loads.map(([videoId]) => videoId)).toEqual([B, C]);
  });

  it('stays in fullscreen across the change', async () => {
    await open();
    await tap(button('Phóng to video'));
    await playToEnd();

    expect(button('Phát ngay')).toBeTruthy();
    await advance(5_300);

    expect(route.videoId).toBe(B);
    expect(container.querySelector('.fixed.inset-0')).toBeTruthy();
  });
});

describe('the queue (Thêm vào hàng chờ)', () => {
  const row = (videoId: string) => ({
    videoId,
    title: record(videoId).title,
    channel: 'Lauren',
    durationText: '5:00',
    thumbnailUrl: '',
  });
  const queue = (...videoIds: string[]) => {
    for (const videoId of videoIds) session.queue.toggle(row(videoId));
  };
  const queued = () => session.queue.items().map((item) => item.videoId);
  const entry = () =>
    document.querySelector<HTMLButtonElement>('[data-bar-list]');
  const sheet = () => document.querySelector('[role="dialog"]');
  const panel = () => sheet()?.querySelector('[data-queue]') ?? null;
  const shut = () => tap(button('Đóng'));
  const titles = () =>
    [...document.querySelectorAll('[data-queue] li [data-queue-title]')].map(
      (node) => node.textContent,
    );
  const said = () =>
    document.querySelector('[data-queue-announcement]')?.textContent;
  const focused = () => document.activeElement?.getAttribute('aria-label');

  async function press(node: HTMLElement | undefined) {
    node?.focus();
    await tap(node);
  }

  it('follows a change made while the next video is opening', async () => {
    let arrive!: () => void;
    const captions = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    const load = env.loadCaptions;
    env.loadCaptions = async (videoId, deps) => {
      if (videoId === B) await captions;
      return load(videoId, deps);
    };
    await open();
    await playToEnd();
    await advance(5_300);
    expect(player.loads).toEqual([]);

    await act(async () => {
      queue(E);
    });
    await settle();
    // Captions that come late open nothing of the video given up.
    await act(async () => arrive());
    await advance(8_000);

    expect(player.loads).toEqual([[E, 0]]);
    expect(route.videoId).toBe(E);
    expect(await storage.getVideo(B)).toBeNull();
  });

  it('plays before the list: the card names it, Phát ngay opens it', async () => {
    queue(E);
    await open();
    await playToEnd();

    expect(card()?.textContent).toContain('Video E');
    expect(card()?.textContent).toContain('Phát sau');
    await tap(button('Phát ngay'));

    expect(player.loads).toEqual([[E, 0]]);
    expect(route.videoId).toBe(E);
    expect(captionsAsked).toEqual([E]);
    expect(listsAsked).toEqual([]);
    expect(queued()).toEqual([]);
  });

  it('then goes back to the playlist where it was left', async () => {
    replies.set('list', playlistReply(['a', 'b'], { count: '2 videos' }));
    queue(D);
    await open({
      source: {
        kind: 'playlist',
        playlistId: LIST,
        title: 'Daily English',
        row: 1,
        linkIndex: null,
      },
    });
    await putPlaylistRow(A);
    await playToEnd();
    await advance(5_300);
    expect(route.videoId).toBe(D);

    // A queued video is a video by itself; the playlist row has not moved.
    await emit(1);
    const rows = await listRecents(storage);
    expect(rows.find((item) => item.playlist)?.videoId).toBe(A);
    expect(
      rows.filter((item) => !item.playlist).map((item) => item.videoId),
    ).toContain(D);

    await playToEnd();
    await advance(5_300);
    expect(route.videoId).toBe(B);
    expect(route.source).toMatchObject({ kind: 'playlist', row: 2 });
  });

  async function putPlaylistRow(videoId: string) {
    await act(async () => {
      await recordPlaylistOpen(
        env.area as StorageAreaLike,
        {
          playlistId: LIST,
          title: 'Daily English',
          channel: 'Lauren',
          videoCount: 2,
          position: 1,
        },
        { videoId, title: 'Video A', thumbnailUrl: '' },
        { stored: true, openedAt: 1 },
        1,
      );
    });
  }

  it('passes over a queued video that cannot play', async () => {
    catalog.delete(D);
    queue(D, E);
    await open();
    await playToEnd();
    await advance(5_300);

    expect(player.loads).toEqual([[E, 0]]);
    expect(queued()).toEqual([]);
  });

  it('keeps the queue through Huỷ', async () => {
    queue(E);
    await open();
    await playToEnd();
    await tap(button('Huỷ'));
    await advance(8_000);

    expect(queued()).toEqual([E]);
    expect(player.loads).toEqual([]);
  });

  it('counts down anew for what the queue now starts with', async () => {
    queue(D, E);
    await open();
    await playToEnd();
    await advance(3_000);
    expect(card()?.textContent).toContain('Video D');

    // The list waits for the learner, then counts from the top.
    await tap(entry());
    expect(card()).toBeNull();
    await tap(button('Đưa lên đầu: Video E'));
    await advance(8_000);
    expect(player.loads).toEqual([]);
    await shut();

    expect(card()?.textContent).toContain('Video E');
    expect(card()?.textContent).toContain('Phát sau 5 giây');
    await advance(5_300);
    expect(player.loads).toEqual([[E, 0]]);
  });

  it('goes on to the list when the queue is cleared in the sheet', async () => {
    queue(E);
    await open();
    await playToEnd();
    await tap(entry());

    await tap(button('Xoá hết'));
    await tap(button('Xác nhận xoá hết hàng chờ'));
    await shut();
    await advance(5_300);

    expect(player.loads).toEqual([[B, 0]]);
  });

  it('stays stopped by Huỷ when the sheet is opened and shut', async () => {
    queue(E);
    await open();
    await playToEnd();
    await tap(button('Huỷ'));

    await tap(entry());
    await shut();
    await advance(8_000);

    expect(card()).toBeNull();
    expect(player.loads).toEqual([]);
  });

  it('drops a queued video that the learner opened by hand', async () => {
    queue(A, E);
    await open();

    expect(queued()).toEqual([E]);
  });

  it('is at the top of the sheet, in the order of play', async () => {
    queue(C, D, E);
    await open({ mode: 'practice' });

    await tap(entry());

    expect(panel()?.querySelector('h2')?.textContent).toBe('Hàng chờ · 3');
    expect(titles()).toEqual(['Video C', 'Video D', 'Video E']);
    // Above the list it plays before.
    expect(
      panel()!.compareDocumentPosition(
        sheet()!.querySelector('[data-sheet-list]')!,
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('is not there while empty', async () => {
    await open();

    await tap(entry());

    expect(sheet()).toBeTruthy();
    expect(panel()).toBeNull();
  });

  it('marks the one played next, and puts another first', async () => {
    queue(C, D, E);
    await open();
    await tap(entry());
    const firstRow = () => panel()?.querySelector('li')?.textContent;

    expect(firstRow()).toContain('Phát kế tiếp');
    expect(button('Đưa lên đầu: Video C')).toBeUndefined();
    expect(button('Chuyển lên: Video D')).toBeUndefined();

    await press(button('Đưa lên đầu: Video E'));

    expect(titles()).toEqual(['Video E', 'Video C', 'Video D']);
    expect(firstRow()).toContain('Phát kế tiếp');
    // Its button left with the move.
    expect(focused()).toBe('Bỏ khỏi hàng chờ: Video E');
    expect(said()).toBe('Đã đưa “Video E” lên đầu hàng chờ.');
  });

  it('removes one and puts the focus on the next', async () => {
    queue(C, D, E);
    await open();
    await tap(entry());

    await press(button('Bỏ khỏi hàng chờ: Video D'));
    expect(titles()).toEqual(['Video C', 'Video E']);
    expect(focused()).toBe('Bỏ khỏi hàng chờ: Video E');
    expect(said()).toBe('Đã bỏ “Video D” khỏi hàng chờ.');

    await press(button('Bỏ khỏi hàng chờ: Video E'));
    expect(focused()).toBe('Bỏ khỏi hàng chờ: Video C');

    await press(button('Bỏ khỏi hàng chờ: Video C'));
    expect(panel()).toBeNull();
    expect(focused()).toBe('Đóng');
  });

  it('asks once before Xoá hết', async () => {
    queue(C, D);
    await open();
    await tap(entry());

    await press(button('Xoá hết'));
    expect(container.textContent).toContain('Xoá hết hàng chờ?');
    expect(focused() ?? document.activeElement?.textContent).toBe('Giữ lại');
    await tap(button('Giữ lại'));
    expect(queued()).toEqual([C, D]);
    expect(document.activeElement?.textContent).toBe('Xoá hết');

    await tap(button('Xoá hết'));
    await tap(button('Xác nhận xoá hết hàng chờ'));
    expect(queued()).toEqual([]);
    expect(said()).toBe('Đã xoá hết hàng chờ.');
    expect(focused()).toBe('Đóng');
    await shut();
    expect(document.activeElement).toBe(entry());
  });
});

describe('Hỏi AI between two sentences', () => {
  beforeEach(async () => {
    await storage.updateSettings({ aiBtwEnabled: true });
    await storage.setAiKey('gemini', 'key');
  });
  const thisSentence = () => button('Câu này') as HTMLButtonElement;

  async function askAt(seconds: number) {
    player.media.time = seconds;
    await emit(1);
    await tap(button('Hỏi AI về video (/btw)'));
  }

  it('asks about the sentence just spoken', async () => {
    await open();

    await askAt(100);

    expect(document.body.textContent).toContain('the second');
    expect(thisSentence().disabled).toBe(false);
  });

  it('has none before the first sentence', async () => {
    catalog.set(
      A,
      record(A, {
        transcript: {
          ...record(A).transcript,
          segments: [
            { id: 'seg_20000', startMs: 20_000, endMs: 25_000, text: 'late' },
          ],
        },
      }),
    );
    await storage.putVideo(catalog.get(A)!);
    await open();

    await askAt(2);

    expect(thisSentence().disabled).toBe(true);
  });
});

describe('the end card', () => {
  const stage = () => container.querySelector('.fixed.inset-0');
  const hidden = (node: Element | null | undefined) =>
    node?.closest('.hidden') !== null;

  it('is a dark layer over the last frame, windowed and fullscreen', async () => {
    await open();
    await playToEnd();

    expect(card()?.classList.contains('video-scrim')).toBe(true);
    expect(card()?.className).not.toContain('bg-card');
    await tap(button('Phóng to video'));
    expect(stage()).toBeTruthy();
    expect(card()?.classList.contains('video-scrim')).toBe(true);
  });

  it('has light text at 4.5:1 or more, even over a white frame', () => {
    const styles = readFileSync('src/styles.css', 'utf8');
    const rule = /\.video-scrim\s*\{([^}]*)\}/.exec(styles)?.[1] ?? '';
    const alpha = Number(
      /background:\s*rgb\(0 0 0 \/ (\d+)%\)/.exec(rule)?.[1] ?? 0,
    );
    expect(rule).toMatch(/color:\s*#fff\b/);
    // White text on the layer over white, sRGB relative luminance.
    const behind = 1 - alpha / 100;
    const onWhite = ((behind + 0.055) / 1.055) ** 2.4;
    expect(1.05 / (onWhite + 0.05)).toBeGreaterThanOrEqual(4.5);
    // The last frame still shows.
    expect(alpha).toBeLessThan(90);
  });

  it('covers the video frame and no more, the button in its corner', async () => {
    await open();
    await playToEnd();
    const frame = card()?.parentElement;

    expect(frame?.className).toContain('container-type');
    const maximize = button('Phóng to video');
    expect(maximize?.closest('[class*="container-type"]')).toBe(frame);
    expect(maximize?.parentElement?.className).toContain('top-2 right-2 z-20');
    expect(
      document.querySelectorAll('[aria-label="Phóng to video"]'),
    ).toHaveLength(1);
  });

  it('keeps maximize and the fullscreen exit reachable', async () => {
    await open();
    await playToEnd();
    await advance(2_000);

    // The card covers the video: the button cannot wait for a tap on it.
    const maximize = button('Phóng to video');
    expect(maximize).toBeTruthy();
    await tap(maximize);

    const exit = button('Thoát toàn màn hình');
    expect(hidden(exit)).toBe(false);
    await advance(1_800);
    expect(hidden(exit)).toBe(false);
    await tap(exit);
    expect(stage()).toBeNull();
    expect(button('Phóng to video')).toBeTruthy();
  });

  it('takes the subtitle overlay off the frame under it', async () => {
    await open();
    player.media.time = 295;
    await emit(1);
    await advance(1_200);
    expect(document.querySelector('[data-riffecho-subtitle]')).toBeTruthy();
    // A real player can report its end a moment short of the last cue's.
    player.media.time = 299.5;
    await emit(0);

    expect(card()).toBeTruthy();
    expect(document.querySelector('[data-riffecho-subtitle]')).toBeNull();
  });
});

describe('why it stopped', () => {
  const REASON = '3 video liền không phát được nên đã dừng.';
  /** The places the reason is in that a screen reader reads. */
  const read = () =>
    [...document.querySelectorAll('p')].filter(
      (node) =>
        node.textContent === REASON &&
        node.closest('[aria-hidden="true"]') === null,
    );
  const onStage = () =>
    container.querySelector('.fixed.inset-0')?.textContent?.includes(REASON);

  beforeEach(() => {
    for (const videoId of [B, C, D]) catalog.delete(videoId);
  });

  it('is read once, though also written under the video', async () => {
    await open();
    await playToEnd();
    await advance(8_000);

    expect(stopLine()).toBe(REASON);
    expect(read()).toHaveLength(1);
    expect(read()[0]?.getAttribute('role')).toBe('status');
  });

  it('shows over the video in fullscreen for a few seconds', async () => {
    await open();
    await tap(button('Phóng to video'));
    await playToEnd();
    await advance(5_300);

    expect(onStage()).toBe(true);
    expect(read()).toHaveLength(1);
    await advance(6_000);
    expect(onStage()).toBe(false);
    expect(stopLine()).toBe(REASON);
  });
});

describe('a video left at its end', () => {
  async function leftAt(videoId: string, segmentId: string) {
    await storage.putVideo(record(videoId));
    storage.enqueueProgress(videoId, {
      activeSegmentId: segmentId,
      loopMarks: [],
      riffState: {},
      lastOpenedAt: 1,
    });
    await storage.flush();
  }

  it('starts from the beginning when opened in Xem', async () => {
    await leftAt(A, 'seg_290000');
    player.media.time = 99;
    await open();

    expect(player.media.time).toBe(0);
  });

  it.each(['practice', 'dictation'] as const)(
    'keeps its place in %s',
    async (mode) => {
      await leftAt(A, 'seg_290000');
      await open({ mode });

      expect(player.media.time).toBe(290);
    },
  );

  it('starts from the beginning when auto-next reaches it', async () => {
    await leftAt(B, 'seg_290000');
    await open();
    await playToEnd();
    await advance(5_300);

    expect(player.loads).toEqual([[B, 0]]);
  });
});

describe('with the switch off', () => {
  beforeEach(async () => {
    await storage.updateSettings({ autoNext: false });
  });

  it.each([
    ['a video from a channel', undefined],
    ['a video opened by itself', null],
  ])('sends nothing and shows nothing for %s', async (_name, source) => {
    await open(source === null ? { source: undefined } : {});
    await playToEnd();
    await advance(20_000);

    expect(card()).toBeNull();
    expect(stopLine()).toBeNull();
    expect([captionsAsked, listsAsked, player.loads]).toEqual([[], [], []]);
  });
});

describe('what is not the end of the video', () => {
  async function nothingFollows() {
    await advance(8_000);
    expect(card()).toBeNull();
    expect([captionsAsked, listsAsked, player.loads]).toEqual([[], [], []]);
  }

  it('is not the end of an ad', async () => {
    await open();
    player.media.duration = 15;
    player.media.time = 1;
    await emit(1);
    await advance(1_200);
    player.media.time = 15;
    await emit(0);

    await nothingFollows();
  });

  it('is not a pause near the end', async () => {
    await open();
    player.media.time = 299;
    await emit(1);
    await advance(1_200);
    await emit(2);

    await nothingFollows();
  });

  it('is not a late event of the last video', async () => {
    await open();
    await playToEnd();
    await advance(5_300);
    player.loads.length = 0;
    captionsAsked.length = 0;

    // The player reports the old end again before the new video plays.
    player.media.time = 300;
    await emit(0);

    await nothingFollows();
  });

  it.each(['practice', 'dictation'] as const)(
    'does nothing in %s',
    async (mode) => {
      await open({ mode });
      await playToEnd();

      await nothingFollows();
    },
  );
});

describe('cancelling the countdown', () => {
  async function counting(start: Partial<Route> = {}) {
    await open(start);
    await playToEnd();
    expect(card()).toBeTruthy();
  }

  async function staysOnA() {
    expect(card()).toBeNull();
    await advance(8_000);
    expect(player.loads).toEqual([]);
    expect(captionsAsked).toEqual([]);
  }

  it('Huỷ brings back the play button', async () => {
    await counting();
    await tap(button('Huỷ'));

    await staysOnA();
    expect(button('Phát video')).toBeTruthy();
  });

  it('seeking back', async () => {
    await counting();
    player.media.time = 100;
    await advance(600);

    await staysOnA();
  });

  it('pressing play', async () => {
    await counting();
    await emit(1);

    await staysOnA();
  });

  it('tapping a transcript row', async () => {
    await counting();
    await tap(button('Phát câu 1'));

    await staysOnA();
  });

  it('changing mode', async () => {
    await counting();
    await act(async () => {
      setRoute((previous) => ({ ...previous, mode: 'practice' }));
    });
    await settle();

    await staysOnA();
  });

  it('opening a sheet', async () => {
    await counting();
    await tap(button('Tra từ'));

    await staysOnA();
  });

  it('leaving the screen', async () => {
    await counting();
    await leave();
    await advance(8_000);

    expect([captionsAsked, player.loads]).toEqual([[], []]);
  });

  it('going to the background without Phát nền', async () => {
    await counting();
    await act(async () => {
      for (const handler of [...env.background]) handler();
    });
    await settle();

    await staysOnA();
  });
});

describe('with Phát nền on', () => {
  beforeEach(async () => {
    await storage.updateSettings({ backgroundAudio: true });
  });

  async function hide() {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => true,
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      for (const handler of [...env.states]) handler(false);
      for (const handler of [...env.background]) handler();
    });
    await settle();
  }

  async function show() {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      for (const handler of [...env.states]) handler(true);
    });
    await settle();
  }

  /** The video plays, the phone is locked, the video ends. */
  async function endLocked() {
    player.media.time = 1;
    await emit(1);
    await advance(1_200);
    await hide();
    env.service = [];
    player.media.time = 300;
    await emit(0);
    await advance(300);
  }

  const line = () =>
    document.querySelector('[data-auto-next-message]')?.textContent;
  const BLOCKED =
    'Điện thoại đã chặn phát video tiếp khi khoá màn hình. Bấm phát để xem tiếp.';

  /** The captions of `held` do not come until called. */
  function holdCaptions(held: string) {
    let release = () => {};
    const gate = new Promise<void>((done) => {
      release = done;
    });
    const read = env.loadCaptions;
    env.loadCaptions = async (videoId, deps) => {
      if (videoId === held) await gate;
      return read(videoId, deps);
    };
    return async () => {
      await act(async () => release());
      await advance(500);
    };
  }

  afterEach(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    });
  });

  it('changes video at once, and keeps the session up', async () => {
    await open();
    await endLocked();

    // No count where nobody can see it.
    expect(player.loads).toEqual([[B, 0]]);
    await emit(3);
    await emit(1);

    expect(env.service).not.toContain('stop');
    // The notification names the new video.
    expect(env.service).toContain('start Video B');

    // And on again, still in the background.
    await advance(1_200);
    player.media.time = 300;
    await emit(0);
    await advance(300);
    expect(player.loads.map(([videoId]) => videoId)).toEqual([B, C]);
  });

  it('counts no further once locked during the count', async () => {
    await open();
    await playToEnd();
    expect(card()).toBeTruthy();

    await hide();

    expect(player.loads).toEqual([[B, 0]]);
  });

  it('changes at once where the page stays visible (Android)', async () => {
    await open();
    await act(async () => {
      for (const handler of [...env.states]) handler(false);
    });
    await playToEnd();
    await advance(300);

    expect(player.loads).toEqual([[B, 0]]);
  });

  it('asks for background time over the gap, and gives it back', async () => {
    await open();
    await endLocked();
    expect(env.service).toContain('hold');

    await emit(1);

    expect(env.service).toContain('release');
  });

  it('ends the session when nothing follows', async () => {
    listed([A]);
    await open();

    await endLocked();

    expect(env.service.at(-1)).toBe('stop');
    expect(line()).toBe('Kênh không còn video nào chưa phát.');
  });

  it('ends the session on Huỷ', async () => {
    await open();
    await playToEnd();
    env.service = [];

    await tap(button('Huỷ'));

    expect(env.service).toContain('stop');
  });

  it('stops everything on the notification Dừng', async () => {
    session.queue.toggle({
      videoId: E,
      title: 'Video E',
      channel: 'Lauren',
      durationText: '5:00',
      thumbnailUrl: '',
    });
    await open();
    await playToEnd();

    await act(async () => {
      env.stopListener?.();
    });
    await advance(8_000);

    expect(player.loads).toEqual([]);
    expect(env.service.at(-1)).toBe('stop');
    // The queue is the learner's: kept, and a sheet does not start it.
    expect(session.queue.items()).toHaveLength(1);
    await tap(document.querySelector('[data-bar-list]'));
    await tap(button('Đóng'));
    await advance(8_000);
    expect(player.loads).toEqual([]);
  });

  it('holds the session while a step is still loading', async () => {
    const release = holdCaptions(B);
    await open();
    player.media.time = 1;
    await emit(1);
    env.service = [];
    await tap(button('Video kế tiếp'));
    await hide();
    // The video on ends while the next one is being read.
    player.media.time = 300;
    await emit(0);
    await advance(300);
    expect(env.service).not.toContain('stop');

    await release();
    // Nor between the change and the new video's first sound.
    expect(player.loads).toEqual([[B, 0]]);
    expect(env.service).not.toContain('stop');
    await emit(1);

    expect(env.service).not.toContain('stop');
    expect(env.service).toContain('start Video B');
  });

  it('drops a step on the notification Dừng', async () => {
    const release = holdCaptions(B);
    await open();
    player.media.time = 1;
    await emit(1);
    await tap(button('Video kế tiếp'));

    await act(async () => {
      env.stopListener?.();
    });
    await release();

    expect(player.loads).toEqual([]);
    expect(route.videoId).toBe(A);
    expect(env.service.at(-1)).toBe('stop');
  });

  it('says on return that the phone blocked the next video', async () => {
    await open();
    await endLocked();
    expect(player.loads).toEqual([[B, 0]]);

    // It never starts.
    await advance(21_000);
    expect(env.service.at(-1)).toBe('stop');

    // Stopped cleanly: a late start is paused.
    await act(async () => {
      player.media.state = 3;
    });
    await emit(1);
    expect(player.media.state).toBe(2);
    await show();

    expect(line()).toBe(BLOCKED);
  });

  it('says so too when the app comes back before the wait is over', async () => {
    await open();
    await endLocked();
    await advance(5_000);
    await show();
    expect(line()).toBeUndefined();

    await advance(16_000);

    expect(line()).toBe(BLOCKED);
  });

  it('calls a video still buffering slow, not blocked', async () => {
    await open();
    await endLocked();
    // Asked to play, it goes on buffering.
    player.driver.play = () => undefined;
    await emit(3);

    await advance(30_000);
    expect(env.service).not.toContain('stop');
    await advance(40_000);
    await show();

    expect(line()).toBe('Chưa tải được video tiếp theo.');
  });

  it('says nothing about a video that did start', async () => {
    await open();
    await endLocked();
    await emit(1);
    await advance(30_000);
    await show();

    expect(line()).toBeUndefined();
    expect(player.media.state).toBe(1);
  });

  describe('the place reached while locked', () => {
    const saved = async (videoId = A) =>
      (await storage.getProgress(videoId))?.activeSegmentId;

    async function lockedInTheFirst() {
      await open();
      player.media.time = 1;
      await emit(1);
      await advance(1_200);
      await hide();
      env.scrolled.length = 0;
    }

    async function playOn(seconds: number, ms = 1_200) {
      player.media.time = seconds;
      await advance(ms);
    }

    it('is saved as the video plays on, with nothing scrolled', async () => {
      await lockedInTheFirst();
      expect(await saved()).toBe('seg_0');

      await playOn(6, 6_000);

      expect(await saved()).toBe('seg_5000');
      expect(env.scrolled).toEqual([]);
    });

    it('is written at most every five seconds', async () => {
      await lockedInTheFirst();
      const writes = vi.spyOn(storage, 'enqueueProgress');

      for (let second = 0; second < 14; second += 1) {
        await playOn(second % 2 ? 6 : 295, 1_000);
      }

      expect(writes.mock.calls.length).toBeGreaterThanOrEqual(2);
      expect(writes.mock.calls.length).toBeLessThanOrEqual(3);
    });

    it('is saved at once on a pause', async () => {
      await lockedInTheFirst();
      player.media.time = 6;

      await emit(2);

      expect(await saved()).toBe('seg_5000');
    });

    it('is saved at once on the notification Dừng', async () => {
      await lockedInTheFirst();
      player.media.time = 6;

      await act(async () => env.stopListener?.());
      await advance(200);

      expect(await saved()).toBe('seg_5000');
    });

    it('is saved when the timer stops the video', async () => {
      session.sleep.set(15);
      await lockedInTheFirst();
      player.media.time = 6;
      vi.setSystemTime(Date.now() + 15 * 60_000);
      await act(async () => env.ring?.());
      await playOn(9.95, 300);

      expect(player.media.state).toBe(2);
      expect(await saved()).toBe('seg_5000');
    });

    it('is never read off an ad', async () => {
      await lockedInTheFirst();
      player.media.duration = 15;

      await playOn(6, 7_000);
      await emit(2);

      expect(await saved()).toBe('seg_0');
    });

    it('is not written over what the screen saved since', async () => {
      await lockedInTheFirst();
      await playOn(6);
      // Reached, and not yet due to be written.
      await playOn(295);
      await show();
      await act(async () => saveActiveSegment(storage, A, 'seg_0'));

      await leave();

      expect(await saved()).toBe('seg_0');
    });

    it('stays with its own video when the next one starts', async () => {
      await lockedInTheFirst();
      player.media.time = 300;
      await emit(0);
      await advance(300);
      expect(player.loads).toEqual([[B, 0]]);
      await emit(3);
      await emit(1);
      await playOn(6, 7_000);

      expect(await saved(A)).toBe('seg_290000');
      expect(await saved(B)).toBe('seg_5000');
    });
  });

  describe('and Hẹn giờ tắt', () => {
    const fifteen = async () => {
      await tap(document.querySelector('[data-sleep-button]'));
      await tap(button('15 phút'));
      await advance(400);
    };

    it('sets the app clock too, and takes it back', async () => {
      await open();
      await fifteen();
      const setting = session.sleep.get();
      expect(env.clock).toEqual([
        setting && 'endsAt' in setting ? setting.endsAt : 0,
      ]);

      await tap(document.querySelector('[data-sleep-button]'));
      await tap(button('Tắt hẹn giờ'));
      await advance(400);

      expect(env.clock.at(-1)).toBe('off');
    });

    it('stops at the app clock when the page sleeps', async () => {
      await open();
      await fifteen();
      player.media.time = 100;
      await emit(1);
      await hide();

      // Only the app's clock rings: the page's own timers did not run.
      vi.setSystemTime(Date.now() + 15 * 60_000);
      await act(async () => env.ring?.());
      await advance(300);

      expect(player.media.state).toBe(2);
      expect(env.service.at(-1)).toBe('stop');
      expect(env.clock.at(-1)).toBe('off');
    });

    it('is not undone by the resume after a lock just before', async () => {
      await open();
      await fifteen();
      player.media.time = 100;
      await emit(1);
      vi.setSystemTime(Date.now() + 15 * 60_000 - 1_000);
      // Locked: the pause the platform would make is to be undone.
      await act(async () => {
        for (const handler of [...env.states]) handler(false);
      });

      vi.setSystemTime(Date.now() + 1_000);
      await act(async () => env.ring?.());
      await advance(3_000);

      expect(player.media.state).toBe(2);
    });
  });
});

describe('stopped while the next video is on its way in', () => {
  /** The player then buffers it and, on its own, starts it. */
  async function thePlayerTriesToStart() {
    await settle();
    await emit(3);
    expect(player.media.state).not.toBe(1);
    await emit(1);
  }

  async function changesVideo(stop: () => void) {
    await open();
    await playToEnd();
    player.onLoad.run = () => {
      player.onLoad.run = undefined;
      stop();
    };
    await advance(5_300);
    expect(player.loads).toEqual([[B, 0]]);
  }

  it('by the notification Dừng, it stays paused', async () => {
    await storage.updateSettings({ backgroundAudio: true });
    await changesVideo(() => env.stopListener?.());

    await thePlayerTriesToStart();

    expect(player.media.state).toBe(2);
  });

  it('by the app going to the background without Phát nền', async () => {
    await changesVideo(() => {
      for (const handler of [...env.background]) handler();
    });

    await thePlayerTriesToStart();

    expect(player.media.state).toBe(2);
  });

  it('by Dừng once the player has it but before it plays', async () => {
    await storage.updateSettings({ backgroundAudio: true });
    await open();
    await playToEnd();
    await advance(5_300);
    await act(async () => {
      env.stopListener?.();
    });

    await thePlayerTriesToStart();

    expect(player.media.state).toBe(2);
  });

  it('by Dừng, no other video is opened when the player refuses it', async () => {
    await storage.updateSettings({ backgroundAudio: true });
    await open();
    await playToEnd();
    await advance(5_300);
    await act(async () => {
      env.stopListener?.();
    });

    await act(async () => {
      player.fail(150);
    });
    await advance(8_000);

    expect(player.loads).toEqual([[B, 0]]);
    expect(captionsAsked).toEqual([B]);
  });

  it('the learner can still play it afterwards', async () => {
    await changesVideo(() => {
      for (const handler of [...env.background]) handler();
    });
    await thePlayerTriesToStart();

    await tap(button('Phát video'));
    await emit(1);

    expect(player.media.state).toBe(1);
  });
});

describe('a next video that cannot be played', () => {
  it('is skipped, and nothing is kept of it', async () => {
    catalog.delete(B);
    catalog.set(C, record(C, { playableInEmbed: false }));
    await open();
    await playToEnd();
    await advance(5_300);

    expect(player.loads).toEqual([[D, 0]]);
    expect((await listRecents(storage)).map((row) => row.videoId).sort()).toEqual(
      [A, D],
    );
  });

  it('stops after three in a row and says so', async () => {
    for (const videoId of [B, C, D]) catalog.delete(videoId);
    await open();
    await playToEnd();
    await advance(8_000);

    expect(player.loads).toEqual([]);
    expect(captionsAsked).toEqual([B, C, D]);
    expect(card()).toBeNull();
    expect(stopLine()).toBe('3 video liền không phát được nên đã dừng.');
  });

  it('is skipped when the player refuses it, three at most', async () => {
    await open();
    await playToEnd();
    await advance(5_300);

    for (const code of [150, 100]) {
      await act(async () => {
        player.fail(code);
      });
      await advance(600);
    }
    expect(player.loads.map(([videoId]) => videoId)).toEqual([B, C, D]);
    await act(async () => {
      player.fail(101);
    });
    await advance(600);

    expect(player.loads).toHaveLength(3);
    expect(stopLine()).toBe('3 video liền không phát được nên đã dừng.');
  });

  it('is left on screen while a sheet is open', async () => {
    await open();
    await playToEnd();
    await advance(5_300);
    await tap(button('Tra từ'));

    await act(async () => {
      player.fail(150);
    });
    await advance(2_000);

    expect(player.loads.map(([videoId]) => videoId)).toEqual([B]);
    expect(card()).toBeNull();
  });

  it('is left on screen in the background without Phát nền', async () => {
    await open();
    await playToEnd();
    await advance(5_300);
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => true,
    });

    await act(async () => {
      player.fail(150);
    });
    await advance(2_000);
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    });

    expect(player.loads.map(([videoId]) => videoId)).toEqual([B]);
  });

  it('is left on screen when the learner opened it', async () => {
    await open();
    await act(async () => {
      player.fail(150);
    });
    await advance(2_000);

    expect(player.loads).toEqual([]);
    expect(listsAsked).toEqual([]);
  });

  it('is not one for lacking captions', async () => {
    env.loadCaptions = async (videoId, deps) => {
      const stored = await deps.getVideo?.(videoId);
      if (stored) return { ok: true, video: stored, cached: true };
      captionsAsked.push(videoId);
      return {
        ok: false,
        reason: 'no-captions',
        video: {
          videoId,
          title: 'Video B',
          channel: 'Lauren',
          durationMs: DURATION_MS,
          thumbnailUrl: '',
        },
      };
    };
    await open();
    await playToEnd();
    await advance(5_300);

    expect(player.loads).toEqual([[B, 0]]);
    expect(container.textContent).toContain(
      'Video này không có phụ đề tiếng Anh.',
    );
  });
});

describe('a video whose channel nobody told', () => {
  it('stops with one line', async () => {
    replies.set('player', { videoDetails: { author: 'Lauren' } });
    await open({ source: undefined });
    await playToEnd();

    expect(card()).toBeNull();
    expect(stopLine()).toBe(
      'Chưa biết kênh của video này nên không tự chuyển.',
    );
    expect(listsAsked).toHaveLength(1);
  });
});

describe('the bar under the video', () => {
  /** A channel's "Videos" tab. */
  const channelList = (names: string[]) => ({
    contents: {
      richGridRenderer: {
        contents: names.map((name) => ({
          richItemRenderer: {
            content: {
              videoRenderer: {
                videoId: id(name),
                title: { simpleText: `Video ${name.toUpperCase()}` },
                lengthText: { simpleText: '5:00' },
              },
            },
          },
        })),
      },
    },
    metadata: {
      channelMetadataRenderer: { title: 'Lauren', externalId: CHANNEL },
    },
  });
  const bar = () => document.querySelector('[data-video-bar]');
  const middle = () =>
    document.querySelector<HTMLButtonElement>('[data-bar-list]');
  const previous = () => button('Video trước') as HTMLButtonElement;
  const next = () => button('Video kế tiếp') as HTMLButtonElement;
  const failed = () =>
    bar()?.querySelector('[data-bar-failed]')?.textContent;
  const barSaid = () => bar()?.querySelector('[role="status"]')?.textContent;
  const off = (control: HTMLButtonElement) =>
    control.getAttribute('aria-disabled') === 'true';
  const channel = (row: number) => ({
    kind: 'channel' as const,
    channelId: CHANNEL,
    name: 'Lauren',
    row,
  });

  it('names the list and steps through it', async () => {
    await open();

    expect(middle()?.textContent).toContain('Lauren');
    expect(middle()?.textContent).toContain('Video của kênh');
    expect(middle()?.getAttribute('aria-label')).toBe(
      'Mở danh sách: Lauren, Video của kênh',
    );
    expect(off(previous())).toBe(true);
    await tap(previous());
    expect(player.loads).toEqual([]);

    await tap(next());

    expect(player.loads).toEqual([[B, 0]]);
    expect(player.cued).toEqual([]);
    expect(route).toEqual({ videoId: B, mode: 'watch', source: channel(2) });
    expect(card()).toBeNull();
    expect(env.mounts).toBe(1);
    expect(captionsAsked).toEqual([B]);
    expect(listsAsked).toEqual([]);

    await tap(previous());

    expect(player.loads.map(([videoId]) => videoId)).toEqual([B, A]);
    expect(route.videoId).toBe(A);
  });

  it('switches once on a double tap', async () => {
    await open();

    await act(async () => {
      next().click();
      next().click();
    });
    await settle();

    expect(player.loads).toEqual([[B, 0]]);
  });

  it('takes a watched video all the same', async () => {
    session.done.add(B);
    await open();

    await tap(next());

    expect(route.videoId).toBe(B);
  });

  it('cancels the countdown and switches once', async () => {
    await open();
    await playToEnd();
    expect(card()).toBeTruthy();

    await tap(next());
    await advance(8_000);

    expect(card()).toBeNull();
    expect(player.loads).toEqual([[B, 0]]);
  });

  it.each(['dictation', 'practice'] as const)(
    'keeps %s, and only cues the video',
    async (mode) => {
      storage.enqueueProgress(A, {
        activeSegmentId: 'seg_290000',
        loopMarks: [],
        riffState: {},
        lastOpenedAt: 1,
      });
      await storage.flush();
      await open({ mode });

      await tap(next());
      await advance(1_000);

      expect(route).toMatchObject({ videoId: B, mode });
      expect(player.cued).toEqual([B]);
      expect(player.media.state).not.toBe(1);
      // The new video starts at its own place, and the old one keeps its.
      expect((await storage.getProgress(B))?.activeSegmentId).not.toBe(
        'seg_290000',
      );
      expect((await storage.getProgress(A))?.activeSegmentId).toBe(
        'seg_290000',
      );
    },
  );

  it('goes to Xem for a video without captions', async () => {
    env.loadCaptions = async (videoId, deps) => {
      const stored = await deps.getVideo?.(videoId);
      if (stored) return { ok: true, video: stored, cached: true };
      return {
        ok: false,
        reason: 'no-captions',
        video: {
          videoId,
          title: 'Silent',
          channel: 'Lauren',
          durationMs: DURATION_MS,
          thumbnailUrl: '',
        },
      };
    };
    await open({ mode: 'dictation' });

    await tap(next());

    expect(route).toMatchObject({ videoId: B, mode: 'watch' });
  });

  it('stops the Mẫu câu sentence that is playing', async () => {
    await storage.putLesson(A, {
      model: 'Google Gemini',
      phrases: [
        {
          en: 'the second',
          vi: 'nghĩa',
          use: 'khi nói',
          segmentId: 'seg_5000',
          startMs: 5_000,
          endMs: 10_000,
        },
      ],
      grammar: [],
      nextPart: 0,
      dryParts: 0,
    });
    await open({ mode: 'phrases' });
    const listen = () =>
      [...document.querySelectorAll('article button')].find((node) =>
        /^(Nghe|Dừng)/.test(node.textContent!),
      )!;
    await tap(listen() as HTMLButtonElement);
    expect(player.media.state).toBe(1);

    await tap(next());
    await advance(1_000);

    expect(player.cued).toEqual([B]);
    expect(player.media.state).not.toBe(1);
  });

  it('keeps Mẫu câu, for a video without captions too', async () => {
    await open({ mode: 'phrases' });

    await tap(next());
    await advance(1_000);

    expect(route).toMatchObject({ videoId: B, mode: 'phrases' });
    expect(player.cued).toEqual([B]);
    expect(player.media.state).not.toBe(1);

    env.loadCaptions = async (videoId) => ({
      ok: false,
      reason: 'no-captions',
      video: {
        videoId,
        title: 'Silent',
        channel: 'Lauren',
        durationMs: DURATION_MS,
        thumbnailUrl: '',
      },
    });
    await tap(next());
    await advance(1_000);

    expect(route).toMatchObject({ mode: 'phrases' });
    expect(route.videoId).not.toBe(B);
    expect(
      [...document.querySelectorAll('button')].map((node) =>
        node.textContent?.trim(),
      ),
    ).toContain('Chép prompt cho AI khác');
  });

  it('is out of the way in Focus, while typing and in fullscreen', async () => {
    shellFocus = true;
    await open();
    expect(bar()).toBeNull();
    await leave();

    shellFocus = false;
    root = createRoot(container);
    await open({ mode: 'dictation' });
    expect(bar()).toBeTruthy();
    const answer = document.querySelector<HTMLTextAreaElement>('textarea');
    await act(async () => answer?.focus());
    await settle();
    expect(bar()).toBeNull();
    await act(async () => answer?.blur());
    await settle();
    expect(bar()).toBeTruthy();

    await act(async () => setRoute((now) => ({ ...now, mode: 'watch' })));
    await settle();
    await tap(button('Phóng to video'));
    expect(bar()).toBeNull();
  });

  it('says a list could not be read, and reads it again on the next tap', async () => {
    session = createAutoNextSession();
    await open();

    await tap(next());

    expect(player.loads).toEqual([]);
    expect(failed()).toBe('Chưa tải được video kế. Bấm lại để thử.');
    expect(barSaid()).toBe(failed());
    replies.set('list', channelList(['a', 'b']));
    await tap(next());

    expect(player.loads).toEqual([[B, 0]]);
  });

  it('turns the button off at the end of the list, keeping the focus', async () => {
    listed([A, B]);
    await open();
    expect(off(next())).toBe(false);
    next().focus();

    await tap(next());

    expect(off(next())).toBe(true);
    expect(next().disabled).toBe(false);
    expect(document.activeElement).toBe(next());
    // The step found its video: nothing to say about the end.
    expect(barSaid()).toBe('');
    expect(off(previous())).toBe(false);
  });

  it('says once that a step found no video', async () => {
    session = createAutoNextSession();
    replies.set('list', channelList(['a']));
    await open();
    next().focus();

    await tap(next());

    expect(off(next())).toBe(true);
    expect(document.activeElement).toBe(next());
    expect(barSaid()).toBe('Không còn video kế tiếp.');
  });

  /** Holds every list reply until called. */
  function holdLists() {
    let release = () => {};
    const gate = new Promise<void>((done) => {
      release = done;
    });
    const answer = env.nativeFetch;
    env.nativeFetch = async (url) => {
      await gate;
      return answer(url);
    };
    return async () => {
      await act(async () => release());
      await advance(1_000);
    };
  }

  /** A list not read yet, so a step waits for it. */
  async function slowStep(start: Partial<Route> = {}) {
    session = createAutoNextSession();
    replies.set('list', channelList(['a', 'b', 'c']));
    const release = holdLists();
    await open(start);
    return release;
  }

  const background = async () => {
    await act(async () => {
      for (const handler of [...env.background]) handler();
    });
    await settle();
  };

  it('cancels the countdown at the tap, before the list is read', async () => {
    session = createAutoNextSession();
    replies.set('list', channelList(['a', 'b', 'c']));
    session.queue.toggle({
      videoId: E,
      title: 'Video E',
      channel: 'Lauren',
      durationText: '5:00',
      thumbnailUrl: '',
    });
    const release = holdLists();
    await storage.putVideo(record(B));
    await open({ videoId: B, source: channel(2) });
    await playToEnd();
    expect(card()?.textContent).toContain('Video E');

    await tap(previous());

    expect(card()).toBeNull();
    await advance(8_000);
    expect(player.loads).toEqual([]);
    await release();
    expect(player.loads).toEqual([[A, 0]]);
  });

  it('drops a step still loading when typing starts', async () => {
    const release = await slowStep({ mode: 'dictation' });
    await tap(next());

    const answer = document.querySelector<HTMLTextAreaElement>('textarea')!;
    await act(async () => answer.focus());
    await settle();
    await release();

    expect(player.loads).toEqual([]);
    expect(route.videoId).toBe(A);
    expect(document.querySelector('textarea')).toBe(answer);
  });

  it('drops a step still loading when a take starts', async () => {
    const release = await slowStep({ mode: 'practice' });
    await tap(next());

    await tap(button('Ghi âm bản của bạn'));
    // The microphone explainer comes first.
    await tap(
      [...document.querySelectorAll('button')].find(
        (node) => node.textContent === 'Cho phép',
      ),
    );
    await release();

    expect(player.loads).toEqual([]);
    expect(route.videoId).toBe(A);
  });

  it('drops a step still loading when the app leaves without Phát nền', async () => {
    const release = await slowStep();
    await tap(next());

    await background();
    await release();

    expect(player.loads).toEqual([]);
    expect(route.videoId).toBe(A);
    // And it can be asked for again.
    await tap(next());
    expect(player.loads).toEqual([[B, 0]]);
  });

  it('lets a step run on in the background with Phát nền', async () => {
    await storage.updateSettings({ backgroundAudio: true });
    const release = await slowStep();
    await tap(next());

    await background();
    await release();

    expect(route.videoId).toBe(B);
  });

  /** The captions of `held` do not come until called. */
  function holdCaptions(held: string) {
    let release = () => {};
    const gate = new Promise<void>((done) => {
      release = done;
    });
    const read = env.loadCaptions;
    env.loadCaptions = async (videoId, deps) => {
      if (videoId === held) await gate;
      return read(videoId, deps);
    };
    return async () => {
      await act(async () => release());
      await advance(1_000);
    };
  }

  it('gives way to a video picked in the sheet', async () => {
    const release = holdCaptions(B);
    await open();
    await tap(next());

    await tap(middle());
    await tap(button('Mở Video C'));
    await release();

    expect(player.loads).toEqual([[C, 0]]);
    expect(route.videoId).toBe(C);
  });

  it('gives way to the video playing, tapped in the sheet', async () => {
    const release = holdCaptions(B);
    await open();
    await tap(next());

    await tap(middle());
    await tap(button('Mở Video A'));
    await release();

    expect(player.loads).toEqual([]);
    expect(route.videoId).toBe(A);
  });

  it('takes the head of the queue, and goes back to the list from it', async () => {
    session.queue.toggle({
      videoId: E,
      title: 'Video E',
      channel: 'Lauren',
      durationText: '5:00',
      thumbnailUrl: '',
    });
    await open();

    await tap(next());

    expect(route.videoId).toBe(E);
    expect(middle()?.textContent).toContain('Hàng chờ');
    expect(session.queue.items()).toEqual([]);

    await tap(previous());

    expect(route).toMatchObject({ videoId: A, source: channel(1) });
  });

  it('is not there for a lone video without a queue', async () => {
    await open({ source: undefined });

    expect(bar()).toBeNull();
  });
});

describe('the sheet of the bar', () => {
  const sheet = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const middle = () =>
    document.querySelector<HTMLButtonElement>('[data-bar-list]');
  const rows = () =>
    [...(sheet()?.querySelectorAll('[data-sheet-list] li') ?? [])].map(
      (row) =>
        row.querySelector('button[aria-label^="Mở "]')?.getAttribute(
          'aria-label',
        ),
    );
  const playing = () => sheet()?.querySelector('[aria-current="true"]');
  const autoSwitch = () =>
    sheet()?.querySelector<HTMLElement>('[role="switch"]');
  const PLAYLIST = {
    kind: 'playlist' as const,
    playlistId: LIST,
    title: 'Daily English',
    row: 1,
    linkIndex: null,
  };

  it('shows the list with the video playing, from what is remembered', async () => {
    await open();

    await tap(middle());

    const title = document.getElementById(
      sheet()!.getAttribute('aria-labelledby')!,
    );
    expect(title?.textContent).toBe('Lauren');
    expect(sheet()?.textContent).toContain('Video của kênh');
    expect(rows()).toEqual(
      ['A', 'B', 'C', 'D', 'E'].map((name) => `Mở Video ${name}`),
    );
    expect(playing()?.getAttribute('aria-label')).toBe('Mở Video A');
    expect(playing()?.textContent).toContain('Đang phát');
    // The video playing is not to be queued after itself.
    expect(button('Thêm vào hàng chờ: Video A')).toBeUndefined();
    expect(button('Thêm vào hàng chờ: Video B')).toBeTruthy();
    expect(listsAsked).toEqual([]);
  });

  it('reads the list on the tap, and again after a failure', async () => {
    session = createAutoNextSession();
    await open({ source: PLAYLIST });
    expect(listsAsked).toEqual([]);

    await tap(middle());

    expect(sheet()?.textContent).toContain(
      'Không tải được playlist. Kiểm tra mạng rồi thử lại.',
    );
    replies.set('list', playlistReply(['a', 'b'], { count: '2 videos' }));
    await tap(button('Thử lại'));

    expect(rows()).toEqual(['Mở Video a', 'Mở Video b']);
    expect(listsAsked).toHaveLength(2);
  });

  it('says so when the list has nothing to play', async () => {
    session = createAutoNextSession();
    replies.set('list', playlistReply([], { count: '0 videos' }));
    await open({ source: PLAYLIST });

    await tap(middle());

    expect(sheet()?.textContent).toContain(
      'Playlist này chưa có video nào xem được.',
    );
  });

  it('opens at the playing row only with nothing queued', async () => {
    env.scrolled.length = 0;
    await open();
    await tap(middle());

    expect(env.scrolled).toHaveLength(1);

    await tap(button('Đóng'));
    expect(sheet()).toBeNull();
    env.scrolled.length = 0;
    session.queue.toggle({
      videoId: E,
      title: 'Video E',
      channel: 'Lauren',
      durationText: '5:00',
      thumbnailUrl: '',
    });
    await tap(middle());

    // The queue is at the top, and stays in view.
    expect(env.scrolled).toEqual([]);
  });

  it('does not ask about Xoá hết again for a queue filled anew', async () => {
    await open();
    await tap(middle());
    await tap(button('Thêm vào hàng chờ: Video B'));
    await tap(button('Xoá hết'));
    await tap(button('Xác nhận xoá hết hàng chờ'));

    await tap(button('Thêm vào hàng chờ: Video C'));

    expect(sheet()?.textContent).not.toContain('Xoá hết hàng chờ?');
    expect(button('Xoá hết')).toBeTruthy();
  });

  it('plays the video tapped and closes', async () => {
    await open();
    await tap(middle());

    await tap(button('Mở Video C'));

    expect(sheet()).toBeNull();
    expect(player.loads).toEqual([[C, 0]]);
    expect(route).toMatchObject({
      videoId: C,
      source: { kind: 'channel', row: 3 },
    });
    expect(document.activeElement).toBe(middle());
  });

  it('closes on the video already playing, and loads nothing', async () => {
    await open();
    await tap(middle());

    await tap(button('Mở Video A'));

    expect(sheet()).toBeNull();
    expect(player.loads).toEqual([]);
  });

  it('reads further videos with Xem thêm', async () => {
    session = createAutoNextSession();
    replies.set(
      'list',
      playlistReply(['a', 'b'], { count: '4 videos', next: 'page2' }),
    );
    await open({ source: PLAYLIST });
    await tap(middle());
    replies.set('list', nextPageReply(['c', 'd']));

    await tap(button('Xem thêm'));

    expect(rows()).toHaveLength(4);
    expect(button('Xem thêm')).toBeUndefined();
  });

  it('plays a queued video tapped, leaving the others', async () => {
    for (const videoId of [D, E]) {
      session.queue.toggle({
        videoId,
        title: record(videoId).title,
        channel: 'Lauren',
        durationText: '5:00',
        thumbnailUrl: '',
      });
    }
    await open();
    await tap(middle());

    await tap(button('Phát ngay: Video E'));

    expect(sheet()).toBeNull();
    expect(route).toMatchObject({
      videoId: E,
      source: { kind: 'queue', after: { videoId: A } },
    });
    expect(session.queue.items().map((item) => item.videoId)).toEqual([D]);
  });

  it('is only the queue for a lone video', async () => {
    session.queue.toggle({
      videoId: E,
      title: 'Video E',
      channel: 'Lauren',
      durationText: '5:00',
      thumbnailUrl: '',
    });
    await open({ source: undefined });

    await tap(middle());

    expect(sheet()?.querySelector('[data-queue]')).toBeTruthy();
    expect(sheet()?.querySelector('[data-sheet-list]')).toBeNull();
    expect(autoSwitch()).toBeFalsy();
  });

  it('has the Tự chuyển video switch, with what it sends', async () => {
    await storage.updateSettings({ autoNext: false });
    await open();
    await tap(middle());

    expect(autoSwitch()?.getAttribute('aria-checked')).toBe('false');
    expect(sheet()?.textContent).toContain('app tự hỏi YouTube');
    await tap(autoSwitch());

    expect((await storage.getIndex()).settings.autoNext).toBe(true);
    expect(autoSwitch()?.getAttribute('aria-checked')).toBe('true');
    await tap(autoSwitch());
    expect((await storage.getIndex()).settings.autoNext).toBe(false);
  });

  it('counts down once shut, when switched on after the video ended', async () => {
    await storage.updateSettings({ autoNext: false });
    await open();
    await playToEnd();
    await tap(middle());

    await tap(autoSwitch());
    expect(card()).toBeNull();
    await tap(button('Đóng'));

    expect(card()?.textContent).toContain('Video B');
  });
});

describe('the queue with Tự chuyển video off', () => {
  const row = (videoId: string) => ({
    videoId,
    title: record(videoId).title,
    channel: 'Lauren',
    durationText: '5:00',
    thumbnailUrl: '',
  });
  const middle = () => document.querySelector('[data-bar-list]');
  const autoSwitch = () => document.querySelector('[role="switch"]');

  beforeEach(async () => {
    await storage.updateSettings({ autoNext: false });
  });

  it('plays by itself after the countdown, and stops there', async () => {
    session.queue.toggle(row(D));
    await open();
    await playToEnd();

    expect(card()?.textContent).toContain('Video D');
    expect(card()?.textContent).toContain('Phát sau 5 giây');
    await advance(5_300);

    expect(player.loads).toEqual([[D, 0]]);
    expect(captionsAsked).toEqual([D]);

    await playToEnd();
    await advance(8_000);

    expect(card()).toBeNull();
    expect(player.loads).toHaveLength(1);
    expect([captionsAsked, listsAsked]).toEqual([[D], []]);
  });

  it('goes on with the list after it once switched on', async () => {
    session.queue.toggle(row(D));
    await open();
    await playToEnd();
    await advance(5_300);
    await tap(middle());
    await tap(autoSwitch());
    await tap(button('Đóng'));

    await playToEnd();
    await advance(5_300);

    expect(player.loads).toEqual([
      [D, 0],
      [B, 0],
    ]);
  });

  it('counts down once a video is queued after the end, when shut', async () => {
    await open();
    await playToEnd();
    await tap(middle());

    await tap(button('Thêm vào hàng chờ: Video C'));
    expect(card()).toBeNull();
    await tap(button('Đóng'));

    expect(card()?.textContent).toContain('Video C');
  });

  it('passes over a queued video that cannot play, then stops', async () => {
    catalog.delete(D);
    session.queue.toggle(row(D));
    await open();
    await playToEnd();
    await advance(8_000);

    expect(player.loads).toEqual([]);
    expect(listsAsked).toEqual([]);
    expect(stopLine()).toBe('Video trong hàng chờ không phát được.');
  });

  it('asks for nothing with an empty queue', async () => {
    await open();
    await playToEnd();
    await advance(8_000);

    expect(card()).toBeNull();
    expect([captionsAsked, listsAsked, player.loads]).toEqual([[], [], []]);
  });

  it('does not play outside Xem', async () => {
    session.queue.toggle(row(D));
    await open({ mode: 'dictation' });
    await playToEnd();
    await advance(8_000);

    expect(card()).toBeNull();
    expect(player.loads).toEqual([]);
  });
});

describe('Hẹn giờ tắt in Xem (#256)', () => {
  it('saves no place in the background without Phát nền', async () => {
    await open();
    player.media.time = 1;
    await emit(1);
    await advance(1_200);
    await act(async () => {
      for (const handler of [...env.states]) handler(false);
      for (const handler of [...env.background]) handler();
    });

    // Heard playing again all the same.
    player.media.time = 6;
    await emit(1);
    await advance(7_000);
    await emit(2);

    expect((await storage.getProgress(A))?.activeSegmentId).toBe('seg_0');
  });

  it('sets no app clock without Phát nền', async () => {
    await open();
    session.sleep.set(15);
    await advance(400);

    expect(env.clock).toEqual([]);
  });

  const sleepButton = () =>
    document.querySelector<HTMLButtonElement>('[data-sleep-button]');
  const sheet = () => document.querySelector('[role="dialog"]');
  const choice = (text: string) =>
    [...(sheet()?.querySelectorAll('button') ?? [])].find(
      (node) => node.textContent === text,
    );
  const line = () =>
    document.querySelector('[data-auto-next-message]')?.textContent;
  const PLAYING = 1;

  async function pick(text: string) {
    await tap(sleepButton());
    await tap(choice(text));
    // The sheet slides out.
    await advance(400);
  }

  /** The clock jumps, as when the app sleeps, and the app is looked at. */
  async function pass(ms: number) {
    vi.setSystemTime(Date.now() + ms);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await advance(100);
  }

  async function playAt(seconds: number) {
    player.media.time = seconds;
    await emit(PLAYING);
    await advance(200);
  }

  async function moveTo(seconds: number) {
    player.media.time = seconds;
    await advance(300);
  }

  it('sets, changes and turns off from the sheet', async () => {
    await open();
    expect(sleepButton()?.getAttribute('aria-label')).toBe('Hẹn giờ tắt');

    await tap(sleepButton());
    expect(sheet()?.textContent).toContain('Hẹn giờ tắt');
    for (const text of ['15 phút', '30 phút', '45 phút', '60 phút']) {
      expect(choice(text)?.getAttribute('aria-pressed')).toBe('false');
    }
    expect(choice('Tắt hẹn giờ')).toBeUndefined();
    await tap(choice('15 phút'));
    await advance(400);

    expect(sheet()).toBeNull();
    expect(sleepButton()?.textContent).toBe("15'");
    expect(sleepButton()?.getAttribute('aria-label')).toBe(
      'Hẹn giờ tắt: còn 15 phút',
    );

    await tap(sleepButton());
    expect(choice('15 phút')?.getAttribute('aria-pressed')).toBe('true');
    await tap(choice('Hết video này'));
    await advance(400);
    expect(sleepButton()?.textContent).toBe('Hết video');

    await pick('Tắt hẹn giờ');
    expect(sleepButton()?.textContent).toBe('');
    expect(session.sleep.get()).toBeNull();
  });

  it('recounts the minutes left on a slow tick and on coming back', async () => {
    await open();
    await pick('15 phút');

    await advance(20_000);
    expect(sleepButton()?.textContent).toBe("15'");
    await advance(50_000);
    expect(sleepButton()?.textContent).toBe("14'");

    await pass(5 * 60_000);
    expect(sleepButton()?.textContent).toBe("9'");
  });

  it('stops at the end of the sentence, once, and says so', async () => {
    await open();
    await pick('15 phút');
    await playAt(2);

    await pass(15 * 60_000);
    expect(player.media.state).toBe(PLAYING);
    await moveTo(4.95);

    expect(player.media.state).toBe(2);
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
    expect(
      document.querySelector('[data-up-next-announcement]')?.textContent,
    ).toBe('Đã tắt theo hẹn giờ.');
    expect(session.sleep.get()).toBeNull();
    expect(sleepButton()?.textContent).toBe('');

    // Playing again is the learner's: nothing stops it, and the line leaves.
    await playAt(6);
    await advance(1_000);
    expect(player.media.state).toBe(PLAYING);
    expect(line()).toBeUndefined();
  });

  it('stops on time by itself, with Tự chuyển video off', async () => {
    await storage.updateSettings({ autoNext: false });
    await open();
    await pick('15 phút');
    await playAt(100);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15 * 60_000);
    });
    await advance(300);

    // No sentence at 1:40: at once.
    expect(player.media.state).toBe(2);
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
  });

  it('waits 15 s at most for a sentence to end', async () => {
    await open();
    await pick('15 phút');
    await playAt(2);

    await pass(15 * 60_000);
    await advance(14_000);
    expect(player.media.state).toBe(PLAYING);
    await advance(1_500);

    expect(player.media.state).toBe(2);
  });

  it('pauses the video when it comes back from an ad', async () => {
    await open();
    await pick('15 phút');
    await playAt(2);
    player.media.duration = 30;
    await advance(300);

    await pass(15 * 60_000);
    await advance(20_000);
    expect(player.media.state).toBe(PLAYING);
    player.media.duration = DURATION_MS / 1000;
    await advance(300);

    expect(player.media.state).toBe(2);
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
  });

  it('plays no next video when the countdown is on', async () => {
    await open();
    await pick('15 phút');
    await playToEnd();
    expect(card()).toBeTruthy();

    await pass(15 * 60_000);
    await advance(8_000);

    expect(card()).toBeNull();
    expect(player.loads).toEqual([]);
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
    // A sheet opened and shut does not start the count again.
    await tap(document.querySelector('[data-bar-list]'));
    await tap(button('Đóng'));
    await advance(8_000);
    expect(player.loads).toEqual([]);
  });

  it('drops a video still loading', async () => {
    let release = () => {};
    const gate = new Promise<void>((done) => {
      release = done;
    });
    const read = env.loadCaptions;
    env.loadCaptions = async (videoId, deps) => {
      if (videoId === B) await gate;
      return read(videoId, deps);
    };
    await open();
    await pick('15 phút');
    await tap(button('Video kế tiếp'));

    await pass(15 * 60_000);
    await act(async () => release());
    await advance(1_000);

    expect(player.loads).toEqual([]);
    expect(route.videoId).toBe(A);
  });

  it('cuts no exercise, and Xem does not start by itself after it', async () => {
    await open({ mode: 'dictation' });
    session.sleep.set(15);
    await playAt(2);

    await pass(15 * 60_000);
    await advance(20_000);
    expect(player.media.state).toBe(PLAYING);
    expect(line()).toBeUndefined();
    expect(session.sleep.get()).toBeNull();

    await emit(2);
    await act(async () => setRoute((now) => ({ ...now, mode: 'watch' })));
    await advance(2_000);

    expect(player.media.state).not.toBe(PLAYING);
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
  });

  it('forgets a deadline passed while the video was not on screen', async () => {
    session.sleep.set(15);
    vi.setSystemTime(Date.now() + 16 * 60_000);

    await open();
    await playAt(2);
    await advance(20_000);

    expect(player.media.state).toBe(PLAYING);
    expect(session.sleep.get()).toBeNull();
    expect(line()).toBeUndefined();
  });

  it('ends with the video, queue and list alike', async () => {
    session.queue.toggle({
      videoId: E,
      title: 'Video E',
      channel: 'Lauren',
      durationText: '5:00',
      thumbnailUrl: '',
    });
    await open();
    await pick('Hết video này');

    await playToEnd();
    await advance(8_000);

    expect(card()).toBeNull();
    expect(player.loads).toEqual([]);
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
    expect(session.sleep.get()).toBeNull();
    expect(session.queue.items()).toHaveLength(1);
  });

  it('ends with the video the learner switched to', async () => {
    await open();
    await pick('Hết video này');
    await storage.putVideo(record(B));
    await tap(button('Video kế tiếp'));
    expect(route.videoId).toBe(B);
    expect(session.sleep.get()).toEqual({ choice: 'video' });

    await playToEnd();
    await advance(8_000);

    expect(player.loads).toEqual([[B, 0]]);
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
  });

  it('takes the count already on when chosen', async () => {
    await open();
    await playToEnd();
    expect(card()).toBeTruthy();

    await pick('Hết video này');
    await advance(8_000);

    expect(card()).toBeNull();
    expect(player.loads).toEqual([]);
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
  });

  it('counts again for the next video after a time chosen over the card', async () => {
    await open();
    await playToEnd();

    await pick('15 phút');
    expect(card()).toBeTruthy();
    await advance(6_000);

    expect(player.loads).toEqual([[B, 0]]);
  });

  it('is called off while waiting for the sentence to end', async () => {
    await open();
    await pick('15 phút');
    await playAt(2);
    await pass(15 * 60_000);

    await pick('Tắt hẹn giờ');
    await advance(20_000);

    expect(player.media.state).toBe(PLAYING);
    expect(line()).toBeUndefined();
  });

  it('is there for a video without captions, and stops it on time', async () => {
    const read = env.loadCaptions;
    env.loadCaptions = async (videoId, deps) =>
      videoId === B
        ? {
            ok: false,
            reason: 'no-captions',
            video: {
              videoId: B,
              title: 'Silent',
              channel: 'Lauren',
              durationMs: DURATION_MS,
              thumbnailUrl: '',
            },
          }
        : read(videoId, deps);
    await open();
    await tap(button('Video kế tiếp'));
    await advance(1_000);
    expect(route.videoId).toBe(B);
    await pick('15 phút');
    await playAt(2);

    await pass(15 * 60_000);

    expect(player.media.state).toBe(2);
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
  });
});

describe('Hẹn giờ tắt: the awkward moments (#256 review)', () => {
  const sleepButton = () =>
    document.querySelector<HTMLButtonElement>('[data-sleep-button]');
  const line = () =>
    document.querySelector('[data-auto-next-message]')?.textContent;
  const PLAYING = 1;

  async function pick(text: string) {
    await tap(sleepButton());
    await tap(button(text));
    await advance(400);
  }

  async function playAt(seconds: number) {
    player.media.time = seconds;
    await emit(PLAYING);
    await advance(200);
  }

  async function moveTo(seconds: number) {
    player.media.time = seconds;
    await advance(300);
  }

  async function pass(ms: number) {
    vi.setSystemTime(Date.now() + ms);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await advance(100);
  }

  const toMode = async (mode: PracticeMode) => {
    await act(async () => setRoute((now) => ({ ...now, mode })));
    await advance(1_000);
  };

  it('rings though its timer came early', async () => {
    await open();
    await pick('15 phút');
    await playAt(100);

    // Two seconds are left when the timer is set anew.
    await pass(15 * 60_000 - 2_000);
    // The clock is set back a little: the timeout fires ahead of the time.
    vi.setSystemTime(Date.now() - 50);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_500);
    });

    expect(player.media.state).toBe(2);
  });

  it('starts nothing when the player ends instead of pausing', async () => {
    await open();
    await pick('15 phút');
    await playAt(298);
    // The answer comes a little after the call, as a real player's does.
    player.driver.pause = () => {
      setTimeout(() => {
        player.media.time = player.media.duration;
        player.emit(0);
      }, 50);
    };

    await pass(15 * 60_000);
    // Heard playing again while the sentence is waited for.
    await emit(PLAYING);
    await moveTo(299.95);
    await advance(8_000);

    expect(card()).toBeNull();
    expect(player.loads).toEqual([]);
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
  });

  it('does not let Xem start a video changed in Luyện', async () => {
    await open();
    session.sleep.set(15);
    await toMode('dictation');
    await tap(button('Video kế tiếp'));
    expect(route.videoId).toBe(B);
    await pass(15 * 60_000);

    // A player that takes its time: it buffers, and a pause comes too late.
    const plays: number[] = [];
    player.driver.play = () => {
      plays.push(1);
      player.emit(3);
    };
    await toMode('watch');

    expect(plays).toEqual([]);
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
  });

  it('stops when the learner seeks during the wait', async () => {
    await open();
    await pick('15 phút');
    await playAt(1);
    await pass(15 * 60_000);
    expect(player.media.state).toBe(PLAYING);

    await moveTo(6);

    expect(player.media.state).toBe(2);
  });

  it('leaves the exercise alone when the mode changes during the wait', async () => {
    await open();
    await pick('15 phút');
    await playAt(1);
    await pass(15 * 60_000);

    await toMode('dictation');
    await playAt(2);
    await advance(20_000);

    expect(player.media.state).toBe(PLAYING);
    expect(session.sleep.get()).toBeNull();
    await toMode('watch');
    expect(line()).toBe('Đã tắt theo hẹn giờ.');
  });

  it('stops past the end of the sentence at a faster speed', async () => {
    await open();
    await pick('15 phút');
    await playAt(4.5);
    await pass(15 * 60_000);
    expect(player.media.state).toBe(PLAYING);

    // At 2x the clock can step over the end between two looks.
    await moveTo(5.15);

    expect(player.media.state).toBe(2);
  });

  it('keeps a video stepped to during the wait from playing', async () => {
    await open();
    await pick('15 phút');
    await playAt(1);
    await pass(15 * 60_000);

    await tap(button('Video kế tiếp'));
    await advance(1_000);
    expect(route.videoId).toBe(B);
    await emit(3);
    await emit(PLAYING);

    expect(player.media.state).toBe(2);
    expect(session.sleep.get()).toBeNull();
  });

  it('marks the retry button while the translation has failed', async () => {
    await storage.updateSettings({
      translationEnabled: true,
      translationSource: 'youtube',
    });
    await open();
    await advance(1_000);

    const retry = [...document.querySelectorAll('button')].find((node) =>
      node.getAttribute('aria-label')?.endsWith('Thử lại tải bản dịch'),
    );
    expect(retry?.getAttribute('aria-label')).toBe(
      'Lỗi dịch. Thử lại tải bản dịch',
    );
    expect(retry?.className).toContain('text-destructive');
    expect(retry?.className).toContain('border-destructive');
  });
});

describe('a video still on its way when the screen moves on', () => {
  const toMode = async (mode: PracticeMode) => {
    await act(async () => setRoute((now) => ({ ...now, mode })));
    await advance(500);
  };

  /** B is in the player, loading, and has made no sound. */
  async function loadingB() {
    await open();
    await playToEnd();
    await advance(5_300);
    expect(player.loads).toEqual([[B, 0]]);
    expect(player.media.state).toBe(-1);
  }

  async function arrives() {
    await emit(3);
    await emit(1);
    await advance(300);
  }

  async function sentencePass() {
    await act(async () => {
      player.media.state = 5;
    });
    await tap(button('Nghe câu'));
    await advance(300);
  }

  it('does not play in Nghe chép', async () => {
    await loadingB();

    await toMode('dictation');
    await arrives();

    expect(player.media.state).toBe(2);
    // A sentence asked for afterwards plays.
    await sentencePass();
    expect(player.media.state).toBe(1);
  });

  it('does not stop the sentence asked for when it never started', async () => {
    await loadingB();
    await toMode('dictation');

    await sentencePass();

    expect(player.media.state).toBe(1);
  });

  it('does not play in Luyện after a step', async () => {
    await open();
    await tap(button('Video kế tiếp'));
    await advance(500);
    expect(player.loads).toEqual([[B, 0]]);

    await toMode('practice');
    await arrives();

    expect(player.media.state).toBe(2);
  });

  function aMicrophone() {
    env.mic = 'granted';
    const microphone = vi.fn(async () => {
      throw new Error('no microphone here');
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: microphone },
    });
    return microphone;
  }

  it('can be recorded after the video stepped to was refused', async () => {
    const microphone = aMicrophone();
    await open();
    await tap(button('Video kế tiếp'));
    await advance(500);
    await act(async () => player.fail(150));
    await toMode('practice');

    await tap(button('Ghi âm'));
    await advance(1_000);

    expect(microphone).toHaveBeenCalled();
  });

  /** A microphone and a recorder that do record. */
  function aRecorder() {
    env.mic = 'granted';
    const takes = { started: 0, released: 0 };
    vi.stubGlobal(
      'MediaRecorder',
      class {
        state = 'inactive';
        mimeType = 'audio/webm';
        ondataavailable: ((event: { data: Blob }) => void) | null = null;
        onstop: (() => void) | null = null;
        start() {
          this.state = 'recording';
          takes.started += 1;
        }
        stop() {
          this.state = 'inactive';
          this.ondataavailable?.({ data: new Blob(['a']) });
          this.onstop?.();
        }
      },
    );
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => ({
          getTracks: () => [{ stop: () => void (takes.released += 1) }],
        }),
      },
    });
    return takes;
  }

  const stopTake = () => button('Dừng ghi âm bản nói');
  /** Nghe mẫu, then its Dừng: Ghi âm is back. */
  async function sample() {
    await tap(button('Nghe mẫu'));
    await advance(300);
    await tap(button('Dừng phát') ?? button('Đang tải… Chạm để dừng'));
    await advance(300);
  }
  const takeKept = () => button('Nghe giọng mình') !== undefined;

  it('keeps no take of a video that starts under it', async () => {
    const takes = aRecorder();
    await loadingB();
    await toMode('practice');
    await advance(21_000);
    // Silent still: asking for the sentence does not get a sound out of it.
    await sample();
    expect(player.media.state).toBe(-1);

    await tap(button('Ghi âm'));
    await advance(1_000);
    expect(stopTake()).toBeTruthy();

    await arrives();

    expect(player.media.state).toBe(2);
    expect(takes.released).toBe(1);
    expect(stopTake()).toBeUndefined();
    expect(takeKept()).toBe(false);
    expect(document.body.textContent).toContain(
      'Không dừng được video trước khi thu — bấm Ghi âm để thử lại.',
    );
    // Paused now: the next take is an ordinary one.
    await tap(button('Ghi âm'));
    await advance(1_000);
    await tap(stopTake());
    await advance(300);
    expect(takeKept()).toBe(true);
  });

  it('drops the take even if nothing else is holding the video', async () => {
    aRecorder();
    await open({ mode: 'practice' });

    await tap(button('Ghi âm'));
    await advance(1_000);
    await emit(1);
    await advance(300);

    expect(player.media.state).toBe(2);
    expect(stopTake()).toBeUndefined();
    expect(takeKept()).toBe(false);
  });

  it('does not let a silent video start after the take either', async () => {
    aRecorder();
    await loadingB();
    await toMode('practice');
    await sample();
    await tap(button('Ghi âm'));
    await advance(1_000);
    await tap(stopTake());
    await advance(300);
    expect(takeKept()).toBe(true);

    await arrives();

    expect(player.media.state).toBe(2);
    expect(takeKept()).toBe(true);
  });

  it('leaves a take recorded over Nghe mẫu alone', async () => {
    const takes = aRecorder();
    await open({ mode: 'practice' });
    await tap(button('Nghe mẫu'));
    await advance(300);
    expect(player.media.state).toBe(1);
    await tap(button('Dừng phát'));

    await tap(button('Ghi âm'));
    await advance(1_000);
    expect(player.media.state).toBe(2);
    await tap(stopTake());
    await advance(300);

    expect(takes.started).toBe(1);
    expect(takeKept()).toBe(true);
  });

  it('stays paused when the app leaves, one listener at a time', async () => {
    await loadingB();

    for (const handler of [...env.background]) {
      await act(async () => handler());
    }
    await arrives();

    expect(player.media.state).toBe(2);
  });
});

describe('the timer while a sheet has paused the video', () => {
  async function deadlineUnderSheet(openSheet: () => Promise<void>) {
    session.sleep.set(15);
    await open();
    player.media.time = 1;
    await emit(1);
    await advance(300);
    await openSheet();
    expect(player.media.state).toBe(2);

    vi.setSystemTime(Date.now() + 15 * 60_000);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await advance(300);
    await tap(button('Đóng'));
    await advance(1_000);

    expect(session.sleep.get()).toBeNull();
    expect(player.media.state).toBe(2);
  }

  it('does not play on after a lookup', async () => {
    await deadlineUnderSheet(() => tap(button('Tra từ')));
  });

  it('does not play on after Giải thích', async () => {
    await storage.setAiKey('gemini', 'test-key-not-real');
    await deadlineUnderSheet(async () => {
      await tap(button('Giải thích câu đang phát'));
    });
  });
});

