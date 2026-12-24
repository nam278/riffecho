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
import { listRecents } from '@/state/library';
import {
  createAutoNextSession,
  rememberView,
  type AutoNextSession,
} from '@/state/next-video';
import type { VideoSource } from '@/state/video-source';
import { getWatchOnly, putWatchOnly } from '@/state/watch-only';

import { playlistReply } from './playlist-fixture';

const env = vi.hoisted(() => ({
  area: null as unknown,
  driver: null as unknown,
  mounts: 0,
  background: new Set<() => void>(),
  appState: new Set<(state: { isActive: boolean }) => void>(),
  stopListener: null as null | (() => void),
  service: [] as string[],
  nativeFetch: null as unknown as (url: unknown) => Promise<Response>,
  loadCaptions: null as unknown as (
    videoId: string,
    deps: {
      getVideo?: (id: string) => Promise<unknown>;
      putVideo?: (video: unknown) => Promise<void>;
    },
  ) => Promise<unknown>,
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
  onAppStateChange: () => () => undefined,
  onAppBackground: (handler: () => void) => {
    env.background.add(handler);
    return () => env.background.delete(handler);
  },
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (
      _event: string,
      handler: (state: { isActive: boolean }) => void,
    ) => {
      env.appState.add(handler);
      return { remove: async () => env.appState.delete(handler) };
    },
  },
}));
vi.mock('@/platform/background-audio', () => ({
  startBackgroundAudio: async (title: string) => {
    env.service.push(`start ${title}`);
  },
  stopBackgroundAudio: async () => {
    env.service.push('stop');
  },
  addBackgroundAudioStopListener: async (listener: () => void) => {
    env.stopListener = listener;
    return { remove: async () => undefined };
  },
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
    load: (videoId, startSeconds) => {
      loads.push([videoId, startSeconds]);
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
    onAdvance: (videoId: string, source: VideoSource) =>
      set((previous) => ({ ...previous, videoId, source })),
    game: {
      enabled: false,
      profile: null,
      play: null,
      reward: null,
      scripture: null,
      armedSkill: null,
      onChecked: vi.fn(),
    },
    focus: true,
    onFocusChange: vi.fn(),
    onBack: vi.fn(),
    onModeChange: vi.fn(),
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
  env.appState.clear();
  env.stopListener = null;
  env.service = [];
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

  it('keeps maximize and the fullscreen exit reachable', async () => {
    await open();
    await playToEnd();
    await advance(2_000);

    // The card covers the video: the button cannot wait for a tap on it.
    const maximize = button('Phóng to video');
    expect(maximize).toBeTruthy();
    expect(maximize?.closest('[class*="container-type"]')).toBeNull();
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
      for (const handler of [...env.appState]) handler({ isActive: false });
      for (const handler of [...env.background]) handler();
    });
    await settle();
  }

  afterEach(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    });
  });

  it('changes video in the background and keeps the session up', async () => {
    await open();
    player.media.time = 1;
    await emit(1);
    await hide();
    env.service = [];
    await advance(1_200);
    player.media.time = 300;
    await emit(0);

    await advance(5_300);
    expect(player.loads).toEqual([[B, 0]]);
    await emit(3);
    await emit(1);

    expect(env.service).not.toContain('stop');
    expect(env.service.at(-1)).toBe('start Video B');

    // And on again, still in the background.
    await advance(1_200);
    player.media.time = 300;
    await emit(0);
    await advance(5_300);
    expect(player.loads.map(([videoId]) => videoId)).toEqual([B, C]);
  });

  it('stops everything on the notification Dừng', async () => {
    await open();
    await playToEnd();
    await hide();

    await act(async () => {
      env.stopListener?.();
    });
    await advance(8_000);

    expect(player.loads).toEqual([]);
    expect(env.service.at(-1)).toBe('stop');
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
