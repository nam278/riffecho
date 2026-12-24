/**
 * The side panel as it runs: the real `usePanelController`, `routeMessage` and
 * `entrypoints/content.ts` together, with fakes only at the edges (`<video>`,
 * microphone, recognizer, `chrome`). Time is faked, so a test waits for exactly
 * as long as it says and a looping bug cannot make it hang.
 *
 * Use with `// @vitest-environment happy-dom` and a `/watch` URL:
 * `// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }`
 */

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { vi } from 'vitest';

import type { PanelController } from '@/app/sidepanel/use-panel-controller';
import { isLoopEvent, routeMessage, type RouterPorts } from '@/lib/background-router';
import type { Msg } from '@/lib/messages';
import { createPlayerDataReply } from '@/lib/player-relay';
import { PARSER_VERSION } from '@/lib/youtube';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

export const VIDEO_ID = 'vidvidvid01';
export const YOUTUBE_TAB = {
  id: 1,
  url: `https://www.youtube.com/watch?v=${VIDEO_ID}`,
};

export const SEGMENTS = [
  { id: 'seg_1000', startMs: 1000, endMs: 1700, text: 'Climate talks resume today' },
  { id: 'seg_5000', startMs: 5000, endMs: 5700, text: 'Hello brave new world' },
  { id: 'seg_9000', startMs: 9000, endMs: 9700, text: 'Third sentence goes here' },
];

export const anchor = { left: 0, top: 0, right: 10, bottom: 10 };

type Listener = (...args: any[]) => unknown;

/** What the tab is showing, as the content script reads it. */
function currentVideoId() {
  return new URL(location.href).searchParams.get('v') ?? '';
}

/** A `<video>` whose clock follows the faked time. */
function createVideo() {
  const clock = {
    base: 0,
    at: 0,
    paused: true,
    rate: 1,
    duration: 100,
    seeking: false,
    now() {
      return clock.paused
        ? clock.base
        : Math.min(
            clock.duration,
            clock.base + ((performance.now() - clock.at) / 1000) * clock.rate,
          );
    },
  };
  const player = document.createElement('div');
  player.id = 'movie_player';
  const video = document.createElement('video');
  player.appendChild(video);
  document.body.appendChild(player);

  let endTimer = 0;
  const armEnd = () => {
    window.clearTimeout(endTimer);
    if (clock.paused) return;
    endTimer = window.setTimeout(
      () => {
        clock.base = clock.duration;
        clock.paused = true;
        video.dispatchEvent(new Event('ended'));
      },
      ((clock.duration - clock.now()) / clock.rate) * 1000,
    );
  };
  Object.defineProperties(video, {
    currentTime: {
      configurable: true,
      get: () => clock.now(),
      set: (value: number) => {
        clock.base = value;
        clock.at = performance.now();
        clock.seeking = true;
        window.setTimeout(() => {
          clock.seeking = false;
          video.dispatchEvent(new Event('seeked'));
        }, 10);
        armEnd();
      },
    },
    paused: { configurable: true, get: () => clock.paused },
    seeking: { configurable: true, get: () => clock.seeking },
    duration: { configurable: true, get: () => clock.duration },
    playbackRate: {
      configurable: true,
      get: () => clock.rate,
      set: (value: number) => {
        clock.base = clock.now();
        clock.at = performance.now();
        clock.rate = value;
      },
    },
    play: {
      configurable: true,
      value: async () => {
        if (!clock.paused) return;
        clock.at = performance.now();
        clock.paused = false;
        armEnd();
      },
    },
    pause: {
      configurable: true,
      value: () => {
        if (clock.paused) return;
        clock.base = clock.now();
        clock.paused = true;
        window.clearTimeout(endTimer);
      },
    },
  });
  video.getBoundingClientRect = () =>
    ({ width: 640, height: 360, left: 0, top: 0, right: 640, bottom: 360 }) as DOMRect;
  return { clock, player, video };
}

/** Shows or hides the document, as a tab switch does to the page in it. */
export function setVisibility(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  });
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  });
  document.dispatchEvent(new Event('visibilitychange'));
}

/** A stored index with these settings; the four without a default are filled. */
export function storedIndex(settings: Record<string, unknown>) {
  return {
    version: 1,
    videoIds: [],
    settings: {
      defaultRepeats: 3,
      defaultRate: 1,
      gapMode: 'normal',
      uiLang: 'vi',
      ...settings,
    },
  };
}

export type ExtensionOptions = {
  inPageFrame?: boolean;
  /** Stored values the panel finds when it opens. */
  stored?: Record<string, unknown>;
};

export async function startExtension(options: ExtensionOptions = {}) {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
      'Date',
    ],
  });
  vi.resetModules();
  document.body.replaceChildren();
  history.replaceState(null, '', `/watch?v=${VIDEO_ID}`);

  const { clock, player, video } = createVideo();
  const relay = (event: MessageEvent) => {
    const data = event.data as { type?: string; requestId: string } | null;
    if (data?.type !== 'GET_PLAYER_DATA') return;
    window.dispatchEvent(
      new MessageEvent('message', {
        source: window as unknown as Window,
        data: createPlayerDataReply(
          {
            videoId: currentVideoId(),
            isLive: false,
            metadata: {
              title: 't',
              channel: 'c',
              durationMs: clock.duration * 1000,
              thumbnailUrl: '',
            },
            tracks: [],
            playabilityStatus: null,
          },
          data.requestId,
        ),
      }),
    );
  };
  window.addEventListener('message', relay);

  const store: Record<string, unknown> = structuredClone(options.stored ?? {});
  const contentListeners: Listener[] = [];
  const panelListeners: Listener[] = [];
  const activated: Listener[] = [];
  let registering = contentListeners;
  const world = {
    /** The active tab of each window; the panel lives in window 1. */
    windows: { 1: YOUTUBE_TAB } as Record<number, { id: number; url: string }>,
    focusedWindow: 1,
    transcriptDelayMs: 0,
    transcriptFetches: 0,
    /** A definitive caption failure instead of the sentences. */
    transcriptFails: false,
  };
  /** The tab's own navigation; the content script notices on its next poll. */
  const navigate = async (path: string) => {
    history.pushState(null, '', path);
    await wait(1500);
  };
  /** Chrome says a tab became active; nothing else has noticed yet. */
  const activate = (tabId: number, windowId = 1) =>
    run(() => activated.forEach((listener) => listener({ tabId, windowId })));
  /** Window 1 shows something else, or the YouTube tab again. */
  const showTab = async (tab: { id: number; url: string }) => {
    world.windows[1] = tab;
    await activate(tab.id);
    await wait(1200);
  };
  /** Everything the panel sent besides the polls, in order. */
  const commands: Msg[] = [];

  const ports: RouterPorts = {
    getTab: async (id) =>
      id === YOUTUBE_TAB.id
        ? YOUTUBE_TAB
        : Object.values(world.windows).find((tab) => tab.id === id),
    queryActiveTab: async (windowId?: number) =>
      world.windows[windowId ?? world.focusedWindow],
    fetchFallback: async () => ({ ok: false, reason: 'no-captions' }),
    sendToTab: async (tabId, message) => {
      if (tabId !== YOUTUBE_TAB.id) throw new Error('no content script');
      if (message.type === 'FETCH_TRANSCRIPT') {
        world.transcriptFetches += 1;
        await new Promise((resolve) =>
          window.setTimeout(resolve, world.transcriptDelayMs),
        );
        if (world.transcriptFails) {
          return { ok: false, reason: 'login-required' };
        }
        return {
          ok: true,
          videoId: message.videoId,
          title: 't',
          channel: 'c',
          durationMs: clock.duration * 1000,
          thumbnailUrl: 'https://i.ytimg.com/a.jpg',
          track: 'manual',
          lang: 'en',
          translated: false,
          format: 'srv3',
          segments: structuredClone(SEGMENTS),
          parserVersion: PARSER_VERSION,
        };
      }
      return new Promise((resolve) => {
        for (const listener of contentListeners) listener(message, {}, resolve);
      });
    },
  };

  const storageArea = {
    get: async (keys?: string | string[] | Record<string, unknown> | null) => {
      if (keys == null) return structuredClone(store);
      const names =
        typeof keys === 'string'
          ? [keys]
          : Array.isArray(keys)
            ? keys
            : Object.keys(keys);
      return Object.fromEntries(
        names.filter((key) => key in store).map((key) => [key, structuredClone(store[key])]),
      );
    },
    set: async (items: Record<string, unknown>) => {
      Object.assign(store, structuredClone(items));
    },
    remove: async (keys: string | string[]) => {
      for (const key of [keys].flat()) delete store[key];
    },
    getBytesInUse: async () => 0,
  };
  const listenerPort = (list: Listener[]) => ({
    addListener: (listener: Listener) => list.push(listener),
    removeListener: (listener: Listener) => {
      const index = list.indexOf(listener);
      if (index >= 0) list.splice(index, 1);
    },
  });

  vi.stubGlobal('chrome', {
    storage: { local: storageArea, onChanged: listenerPort([]) },
    runtime: {
      id: 'x',
      getURL: (path: string) => `chrome-extension://x/${path}`,
      onMessage: {
        addListener: (listener: Listener) => registering.push(listener),
        removeListener: (listener: Listener) => {
          for (const list of [contentListeners, panelListeners]) {
            const index = list.indexOf(listener);
            if (index >= 0) list.splice(index, 1);
          }
        },
      },
      sendMessage: async (message: Msg) => {
        if (isLoopEvent(message)) {
          for (const listener of [...panelListeners]) {
            listener(message, { tab: { id: YOUTUBE_TAB.id } }, () => {});
          }
          return undefined;
        }
        if (message.type !== 'GET_VIDEO_STATE' && message.type !== 'FETCH_TRANSCRIPT') {
          commands.push(message);
        }
        return routeMessage(message, ports);
      },
    },
    windows: { getCurrent: async () => ({ id: 1 }) },
    tabs: {
      onActivated: listenerPort(activated),
      onRemoved: listenerPort([]),
      create: async () => ({ id: 99 }),
      remove: async () => {},
      query: async () => [world.windows[1]],
    },
  });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 404 })));

  vi.stubGlobal('defineContentScript', (definition: unknown) => definition);
  const content = (await import('@/entrypoints/content')).default as unknown as {
    main(): void;
  };
  content.main();
  registering = panelListeners;

  const { usePanelController } = await import(
    '@/app/sidepanel/use-panel-controller'
  );
  const { useRiffStore } = await import('@/app/sidepanel/store');
  let controller: PanelController | null = null;
  function Probe() {
    controller = usePanelController({ inPageFrame: options.inPageFrame ?? false });
    return null;
  }
  const host = document.createElement('div');
  document.body.appendChild(host);
  let root: Root | null = createRoot(host);

  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms)) as unknown as Promise<void>;
  const run = async (action: () => unknown) => {
    await act(async () => {
      await action();
    });
    await wait(0);
  };

  await act(async () => root?.render(createElement(Probe)));
  await wait(400);

  return {
    panel: () => {
      if (!controller) throw new Error('panel not rendered');
      return controller;
    },
    store: useRiffStore,
    stored: store,
    world,
    commands,
    clock,
    player,
    video,
    wait,
    run,
    navigate,
    showTab,
    activate,
    setHidden: (hidden: boolean) => run(() => setVisibility(hidden)),
    async dispose() {
      await act(async () => root?.unmount());
      root = null;
      window.removeEventListener('message', relay);
      vi.useRealTimers();
      vi.unstubAllGlobals();
    },
  };
}

export type Extension = Awaited<ReturnType<typeof startExtension>>;
