/**
 * The side panel as it runs: the real `usePanelController`, `routeMessage`,
 * optionally `entrypoints/background.ts`, and `entrypoints/content.ts`
 * together, with fakes only at the edges (`<video>`,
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
        // Queued, as the media element's own.
        window.setTimeout(() => video.dispatchEvent(new Event('play')));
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

/** What the document says of itself; no event. */
function stubVisibility(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  });
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  });
}

/** Shows or hides the document, as a tab switch does to the page in it. */
export function setVisibility(hidden: boolean) {
  stubVisibility(hidden);
  document.dispatchEvent(new Event('visibilitychange'));
}

/**
 * The YouTube tab goes behind another one while the side panel stays in view:
 * only the content script's page is hidden. The two share one document here,
 * so it is hidden just for the content script's own listeners.
 */
function tellTabHidden(listeners: EventListenerOrEventListenerObject[]) {
  const before = document.visibilityState === 'hidden';
  stubVisibility(true);
  const event = new Event('visibilitychange');
  for (const listener of listeners) {
    if (typeof listener === 'function') listener(event);
    else listener.handleEvent(event);
  }
  stubVisibility(before);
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
  /** Send the panel's messages through `entrypoints/background.ts`. */
  background?: boolean;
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
  // An earlier test may have left the shared document hidden.
  setVisibility(false);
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
              title: world.playerTitle(currentVideoId()),
              channel: world.playerTitle(currentVideoId()) && 'c',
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
  const changed: Listener[] = [];
  let registering = contentListeners;
  const world = {
    /** The active tab of each window; the panel lives in window 1. */
    windows: { 1: YOUTUBE_TAB } as Record<number, { id: number; url: string }>,
    focusedWindow: 1,
    transcriptDelayMs: 0,
    transcriptFetches: 0,
    /** A definitive caption failure instead of the sentences. */
    transcriptFails: false,
    /** What the player says of a video; `''` for one it does not know yet. */
    playerTitle: (videoId: string) => `title of ${videoId}`,
  };
  /** The tab's own navigation; the content script notices on its next poll. */
  const navigate = async (path: string) => {
    history.pushState(null, '', path);
    await wait(1500);
  };
  /** Chrome says a tab became active; nothing else has noticed yet. */
  const activate = (tabId: number, windowId = 1) =>
    run(() => activated.forEach((listener) => listener({ tabId, windowId })));
  /** The content script's own `visibilitychange` listeners. */
  const tabVisibility: EventListenerOrEventListenerObject[] = [];
  /** Window 1 shows something else, or the YouTube tab again. */
  const showTab = async (tab: { id: number; url: string }) => {
    world.windows[1] = tab;
    await activate(tab.id);
    const away = tab.id !== YOUTUBE_TAB.id;
    await run(() => {
      // The in-page panel lives in that tab, so it is hidden with it.
      if (options.inPageFrame) setVisibility(away);
      else if (away) tellTabHidden(tabVisibility);
    });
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

  let backgroundListener: Listener | null = null;
  const inPageSender = {
    url: 'chrome-extension://x/sidepanel.html?surface=in-page',
    tab: { id: YOUTUBE_TAB.id },
  };
  const fromPanel = (message: Msg) =>
    backgroundListener
      ? new Promise((resolve) =>
          backgroundListener?.(
            message,
            options.inPageFrame
              ? inPageSender
              : { url: 'chrome-extension://x/sidepanel.html' },
            resolve,
          ),
        )
      : routeMessage(message, ports);

  vi.stubGlobal('chrome', {
    sidePanel: { setPanelBehavior: async () => {} },
    storage: { local: storageArea, onChanged: listenerPort(changed) },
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
        return fromPanel(message);
      },
    },
    windows: { getCurrent: async () => ({ id: 1 }) },
    tabs: {
      onActivated: listenerPort(activated),
      onRemoved: listenerPort([]),
      create: async () => ({ id: 99 }),
      remove: async () => {},
      get: (id: number) => ports.getTab(id),
      query: async (query: { windowId?: number }) => [
        world.windows[query?.windowId ?? world.focusedWindow],
      ],
      sendMessage: (
        tabId: number,
        message: Msg,
        reply: (response: unknown) => void,
      ) => {
        void ports.sendToTab(tabId, message).then(reply, () => reply(undefined));
      },
    },
  });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 404 })));

  vi.stubGlobal('defineContentScript', (definition: unknown) => definition);
  const content = (await import('@/entrypoints/content')).default as unknown as {
    main(): void;
  };
  const add = document.addEventListener.bind(document);
  const spy = vi
    .spyOn(document, 'addEventListener')
    .mockImplementation((type, listener, opts) => {
      if (type === 'visibilitychange') tabVisibility.push(listener);
      add(type, listener, opts);
    });
  content.main();
  spy.mockRestore();
  if (options.background) {
    vi.stubGlobal('defineBackground', (main: () => void) => main());
    const registerContent = registering;
    const port: Listener[] = [];
    registering = port;
    await import('@/entrypoints/background');
    backgroundListener = port[0] ?? null;
    registering = registerContent;
  }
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

  /** Another window writes a key, or removes it, and Chrome says so. */
  const writeElsewhere = (key: string, value?: unknown) =>
    run(() => {
      const change = { oldValue: store[key], newValue: value };
      if (value === undefined) delete store[key];
      else store[key] = structuredClone(value);
      for (const listener of [...changed]) listener({ [key]: change }, 'local');
    });

  return {
    writeElsewhere,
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
    /** The side panel alone is closed to view: the YouTube tab stays in front. */
    hidePanel: () =>
      run(() => {
        for (const listener of tabVisibility) {
          document.removeEventListener('visibilitychange', listener);
        }
        setVisibility(true);
        for (const listener of tabVisibility) {
          document.addEventListener('visibilitychange', listener);
        }
      }),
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
