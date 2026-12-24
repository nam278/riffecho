// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createYouTubePlayerDriver,
  loadYouTubeApi,
  mountYouTubePlayer,
  type YouTubeApi,
  type YouTubePlayerInstance,
} from '@/platform/youtube-player';

function fakeApi() {
  const listeners = new Map<string, Array<(e: { data: number }) => void>>();
  const instance = {
    playVideo: vi.fn(),
    pauseVideo: vi.fn(),
    seekTo: vi.fn(),
    getCurrentTime: vi.fn(() => 1.5),
    getDuration: vi.fn(() => 10),
    getPlayerState: vi.fn(() => 1),
    setPlaybackRate: vi.fn(),
    unloadModule: vi.fn(),
    addEventListener: vi.fn(
      (name: string, cb: (e: { data: number }) => void) => {
        listeners.set(name, [...(listeners.get(name) ?? []), cb]);
      },
    ),
    destroy: vi.fn(),
  } satisfies YouTubePlayerInstance;

  let captured: {
    element: HTMLElement;
    options: {
      width: string;
      height: string;
      videoId: string;
      playerVars: Record<string, unknown>;
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        onError: (event: { data: number }) => void;
      };
    };
  } | null = null;

  const api: YouTubeApi = {
    Player: class {
      constructor(element: HTMLElement, options: unknown) {
        captured = { element, options: options as never };
        queueMicrotask(() => captured?.options.events.onReady());
        return instance;
      }
    } as never,
  };

  const fireStateChange = (data: number) => {
    for (const cb of listeners.get('onStateChange') ?? []) cb({ data });
  };
  const fireApiChange = () => {
    for (const cb of listeners.get('onApiChange') ?? []) cb({ data: 0 });
  };
  /** An error after ready, to every listener as the API does it. */
  const fireError = (data: number) => {
    captured?.options.events.onError({ data });
    for (const cb of listeners.get('onError') ?? []) cb({ data });
  };

  return {
    api,
    instance,
    captured: () => captured,
    fireStateChange,
    fireApiChange,
    fireError,
  };
}

describe('createYouTubePlayerDriver', () => {
  it('mounts the video and resolves after onReady', async () => {
    const host = document.createElement('div');
    const { api, captured, instance } = fakeApi();

    const driver = await createYouTubePlayerDriver(host, 'abc123', { api });

    // Native captions unloaded so dictation answers cannot leak in-frame.
    expect(instance.unloadModule).toHaveBeenCalledWith('captions');
    expect(captured()?.element).toBe(host);
    expect(captured()?.options.width).toBe('100%');
    expect(captured()?.options.height).toBe('100%');
    expect(captured()?.options.videoId).toBe('abc123');
    expect(captured()?.options.playerVars.playsinline).toBe(1);
    expect(captured()?.options.playerVars.autoplay).toBe(0);
    expect(captured()?.options.playerVars.cc_load_policy).toBe(0);
    // App-owned fullscreen keeps the Xem subtitle overlay; native fullscreen off.
    expect(captured()?.options.playerVars.fs).toBe(0);
    expect(captured()?.options.playerVars.origin).toBe(window.location.origin);
    expect(driver.getCurrentTime()).toBe(1.5);
  });

  it('passes an explicit origin and omits it for null', async () => {
    const { api, captured } = fakeApi();

    await createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
      api,
      origin: 'https://www.youtube.com',
    });
    expect(captured()?.options.playerVars.origin).toBe(
      'https://www.youtube.com',
    );

    await createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
      api,
      origin: null,
    });
    expect(captured()?.options.playerVars).not.toHaveProperty('origin');
  });

  it('passes autoplay: 1 only when requested (opened into Xem)', async () => {
    const { api, captured } = fakeApi();

    await createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
      api,
      autoplay: true,
    });
    expect(captured()?.options.playerVars.autoplay).toBe(1);
  });

  it('unloads captions again on every state change (lazy module load)', async () => {
    const { api, instance, fireStateChange } = fakeApi();
    await createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
      api,
    });
    expect(instance.unloadModule).toHaveBeenCalledTimes(1);
    fireStateChange(1);
    fireStateChange(2);
    expect(instance.unloadModule).toHaveBeenCalledTimes(3);
    expect(instance.unloadModule).toHaveBeenLastCalledWith('captions');
  });

  it('unloads captions when a module loads later, even while paused', async () => {
    const { api, instance, fireApiChange } = fakeApi();
    await createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
      api,
    });
    instance.unloadModule.mockClear();
    // No state change: the caption module finishing its load only fires
    // onApiChange.
    fireApiChange();
    expect(instance.unloadModule).toHaveBeenCalledExactlyOnceWith('captions');
  });

  it('unloads again after a module load, which can paint later', async () => {
    vi.useFakeTimers();
    try {
      const { api, instance, fireApiChange } = fakeApi();
      await createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
        api,
      });
      // Past the repeat that follows a mount.
      await vi.advanceTimersByTimeAsync(5_000);
      instance.unloadModule.mockClear();

      fireApiChange();
      expect(instance.unloadModule).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(250);
      expect(instance.unloadModule).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(750);
      expect(instance.unloadModule).toHaveBeenCalledTimes(3);
      await vi.advanceTimersByTimeAsync(1_500);
      expect(instance.unloadModule).toHaveBeenCalledTimes(4);
      expect(instance.unloadModule).toHaveBeenLastCalledWith('captions');
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops the pending caption unloads on destroy', async () => {
    vi.useFakeTimers();
    try {
      const { api, instance, fireApiChange } = fakeApi();
      const driver = await createYouTubePlayerDriver(
        document.createElement('div'),
        'abc123',
        { api },
      );
      fireApiChange();
      driver.destroy();
      instance.unloadModule.mockClear();
      await vi.advanceTimersByTimeAsync(3_000);
      expect(instance.unloadModule).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps unloading captions through a long pass, until paused', async () => {
    vi.useFakeTimers();
    try {
      const { api, instance, fireStateChange } = fakeApi();
      await createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
        api,
      });
      fireStateChange(1);
      // Buffering in the middle keeps the pass going.
      fireStateChange(3);
      instance.unloadModule.mockClear();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(instance.unloadModule).toHaveBeenCalledTimes(5);

      // A second PLAYING does not add a second timer.
      fireStateChange(1);
      fireStateChange(1);
      instance.unloadModule.mockClear();
      await vi.advanceTimersByTimeAsync(2_000);
      expect(instance.unloadModule).toHaveBeenCalledTimes(1);

      // Paused, the repeat runs on for 5 s and ends.
      fireStateChange(2);
      await vi.advanceTimersByTimeAsync(5_000);
      instance.unloadModule.mockClear();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(instance.unloadModule).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps repeating through a module load in a long pass', async () => {
    vi.useFakeTimers();
    try {
      const { api, instance, fireStateChange, fireApiChange } = fakeApi();
      await createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
        api,
      });
      fireStateChange(1);
      fireApiChange();
      await vi.advanceTimersByTimeAsync(3_000);
      instance.unloadModule.mockClear();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(instance.unloadModule).toHaveBeenCalledTimes(5);
    } finally {
      vi.useRealTimers();
    }
  });

  /** Calls in the 10 s that follow, and no timer left behind. */
  const settle = async (unload: ReturnType<typeof vi.fn>) => {
    unload.mockClear();
    await vi.advanceTimersByTimeAsync(4_999);
    const before = unload.mock.calls.length;
    // The last one, at 5 s, catches a module that finished loading late.
    await vi.advanceTimersByTimeAsync(1);
    const atEnd = unload.mock.calls.length - before;
    await vi.advanceTimersByTimeAsync(5_000);
    return { calls: unload.mock.calls.length, atEnd };
  };

  it('keeps captions off for 5 s after a cold mount, then stops', async () => {
    vi.useFakeTimers();
    try {
      const { api, instance } = fakeApi();
      await createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
        api,
      });

      expect(await settle(instance.unloadModule)).toEqual({
        calls: 3,
        atEnd: 1,
      });
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['paused', 2],
    ['ended', 0],
    ['cued', 5],
    ['unstarted', -1],
  ])('keeps captions off for 5 s after it is %s', async (_name, state) => {
    vi.useFakeTimers();
    try {
      const { api, instance, fireStateChange } = fakeApi();
      await createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
        api,
      });
      fireStateChange(1);
      await vi.advanceTimersByTimeAsync(20_000);

      fireStateChange(state);

      expect(await settle(instance.unloadModule)).toEqual({
        calls: 3,
        atEnd: 1,
      });
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['played on after a pause', false],
    ['played before it was ready', true],
  ])('keeps repeating in a video that %s', async (_name, beforeReady) => {
    vi.useFakeTimers();
    try {
      const { api, instance, fireStateChange } = fakeApi();
      const mounting = createYouTubePlayerDriver(
        document.createElement('div'),
        'abc123',
        { api },
      );
      if (beforeReady) fireStateChange(1);
      await mounting;
      if (!beforeReady) {
        fireStateChange(2);
        await vi.advanceTimersByTimeAsync(1_000);
        fireStateChange(1);
      }
      await vi.advanceTimersByTimeAsync(10_000);
      instance.unloadModule.mockClear();

      await vi.advanceTimersByTimeAsync(10_000);

      expect(instance.unloadModule).toHaveBeenCalledTimes(5);
    } finally {
      vi.useRealTimers();
    }
  });

  it('leaves no timer behind when destroyed while paused', async () => {
    vi.useFakeTimers();
    try {
      const { api, instance, fireStateChange } = fakeApi();
      const driver = await createYouTubePlayerDriver(
        document.createElement('div'),
        'abc123',
        { api },
      );
      fireStateChange(2);
      driver.destroy();
      instance.unloadModule.mockClear();

      expect(vi.getTimerCount()).toBe(0);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(instance.unloadModule).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('starts no timer for a player that was given up on', async () => {
    vi.useFakeTimers();
    try {
      const { api, fireStateChange } = fakeApi();
      const driver = await createYouTubePlayerDriver(
        document.createElement('div'),
        'abc123',
        { api },
      );
      driver.destroy();
      fireStateChange(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops the caption timer on destroy', async () => {
    vi.useFakeTimers();
    try {
      const { api, instance, fireStateChange } = fakeApi();
      const driver = await createYouTubePlayerDriver(
        document.createElement('div'),
        'abc123',
        { api },
      );
      fireStateChange(1);
      driver.destroy();
      instance.unloadModule.mockClear();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(instance.unloadModule).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('unloads captions again after a seek, without setting a track', async () => {
    const { api, instance } = fakeApi();
    // `setOption('captions', 'track', {})` showed the whole sentence.
    const loaded = Object.assign(instance, { setOption: vi.fn() });
    const driver = await createYouTubePlayerDriver(
      document.createElement('div'),
      'abc123',
      { api },
    );
    loaded.unloadModule.mockClear();
    driver.seekTo(30);
    expect(loaded.seekTo).toHaveBeenCalledWith(30, true);
    expect(loaded.unloadModule).toHaveBeenCalledExactlyOnceWith('captions');
    expect(loaded.setOption).not.toHaveBeenCalled();
  });

  it('delegates transport calls and unsubscribes listeners', async () => {
    const { api, instance } = fakeApi();
    const driver = await createYouTubePlayerDriver(
      document.createElement('div'),
      'abc123',
      { api },
    );
    const onState = vi.fn();
    const onError = vi.fn();
    const unsubState = driver.subscribeState(onState);
    const unsubError = driver.subscribeError(onError);

    driver.play();
    driver.pause();
    driver.seekTo(3);
    driver.setPlaybackRate(0.75);
    driver.destroy();

    expect(instance.playVideo).toHaveBeenCalledOnce();
    expect(instance.pauseVideo).toHaveBeenCalledOnce();
    expect(instance.seekTo).toHaveBeenCalledWith(3, true);
    expect(instance.setPlaybackRate).toHaveBeenCalledWith(0.75);
    expect(instance.addEventListener).toHaveBeenCalledWith(
      'onStateChange',
      expect.any(Function),
    );
    expect(instance.addEventListener).toHaveBeenCalledWith(
      'onError',
      expect.any(Function),
    );
    expect(instance.destroy).toHaveBeenCalledOnce();
    unsubState();
    unsubError();
  });

  it('tells a late subscriber about an error that came after ready', async () => {
    const { api, fireError } = fakeApi();
    const driver = await createYouTubePlayerDriver(
      document.createElement('div'),
      'abc123',
      { api },
    );
    const early = vi.fn();
    driver.subscribeError(early);
    expect(early).not.toHaveBeenCalled();

    fireError(150);
    expect(early).toHaveBeenCalledWith(150);
    const late = vi.fn();
    driver.subscribeError(late);
    expect(late).toHaveBeenCalledWith(150);
  });

  it('rejects the mount when the player errors before ready', async () => {
    const api: YouTubeApi = {
      Player: class {
        constructor(_element: HTMLElement, options: unknown) {
          queueMicrotask(() =>
            (
              options as {
                events: { onError: (event: { data: number }) => void };
              }
            ).events.onError({ data: 153 }),
          );
          return {
            playVideo() {},
            pauseVideo() {},
            seekTo() {},
            getCurrentTime: () => 0,
            getDuration: () => 0,
            getPlayerState: () => 0,
            setPlaybackRate() {},
            addEventListener() {},
            destroy() {},
          } satisfies YouTubePlayerInstance;
        }
      } as never,
    };

    await expect(
      createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
        api,
      }),
    ).rejects.toMatchObject({ name: 'YouTubeMountError', code: 153 });
  });

  it('fails the mount instead of hanging when ready never fires (network loss)', async () => {
    vi.useFakeTimers();
    try {
      const instance = {
        playVideo() {},
        pauseVideo() {},
        seekTo() {},
        getCurrentTime: () => 0,
        getDuration: () => 0,
        getPlayerState: () => 0,
        setPlaybackRate() {},
        addEventListener() {},
        destroy: vi.fn(),
      } satisfies YouTubePlayerInstance;
      let capturedEvents: { onReady: () => void } | null = null;
      const api: YouTubeApi = {
        Player: class {
          constructor(_element: HTMLElement, options: unknown) {
            capturedEvents = (
              options as { events: { onReady: () => void } }
            ).events;
            return instance;
          }
        } as never,
      };

      const pending = createYouTubePlayerDriver(
        document.createElement('div'),
        'abc123',
        { api, mountTimeoutMs: 1_000 },
      );
      const assertion = expect(pending).rejects.toThrow('timed out');
      await vi.advanceTimersByTimeAsync(1_000);
      await assertion;
      expect(instance.destroy).toHaveBeenCalledOnce();
      // A late onReady after the timeout must not throw or resurrect.
      expect(() => capturedEvents?.onReady()).not.toThrow();
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects the API load when the script never arrives (no onerror on blackholed networks)', async () => {
    vi.useFakeTimers();
    // Keep the script element from ever loading or erroring (happy-dom would
    // otherwise fail it immediately) so only the load timeout can settle.
    const appendSpy = vi
      .spyOn(document.head, 'appendChild')
      .mockImplementation(((node: Node) => node) as never);
    try {
      const pending = loadYouTubeApi();
      const assertion = expect(pending).rejects.toThrow('timed out');
      await vi.advanceTimersByTimeAsync(15_000);
      await assertion;
    } finally {
      appendSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it('rejects when the player constructor throws', async () => {
    const api: YouTubeApi = {
      Player: class {
        constructor() {
          throw new Error('embed blocked');
        }
      } as never,
    };

    await expect(
      createYouTubePlayerDriver(document.createElement('div'), 'abc123', {
        api,
      }),
    ).rejects.toThrow('embed blocked');
  });
});

type FakeEvents = {
  onReady: () => void;
  onError: (event: { data: number }) => void;
};

/**
 * Like the real API, the Player replaces its target element with an iframe.
 * Nothing fires on its own: the test drives each instance's events.
 */
function replacingApi() {
  const players: Array<{
    target: HTMLElement;
    iframe: HTMLElement;
    events: FakeEvents;
    instance: YouTubePlayerInstance & { destroy: ReturnType<typeof vi.fn> };
  }> = [];
  const api: YouTubeApi = {
    Player: class {
      constructor(target: HTMLElement, options: unknown) {
        // A stand-in: happy-dom refuses to load a real iframe.
        const iframe = document.createElement('figure');
        target.replaceWith(iframe);
        const instance = {
          playVideo: vi.fn(),
          pauseVideo: vi.fn(),
          seekTo: vi.fn(),
          getCurrentTime: () => 0,
          getDuration: () => 0,
          getPlayerState: () => 0,
          setPlaybackRate: vi.fn(),
          unloadModule: vi.fn(),
          addEventListener: vi.fn(),
          destroy: vi.fn(() => iframe.remove()),
        };
        players.push({
          target,
          iframe,
          events: (options as { events: FakeEvents }).events,
          instance,
        });
        return instance;
      }
    } as never,
  };
  return { api, players };
}

describe('mountYouTubePlayer retry', () => {
  function host() {
    const element = document.createElement('div');
    document.body.appendChild(element);
    return element;
  }

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  const frames = (target: HTMLElement) => [
    ...target.querySelectorAll('figure'),
  ];

  it('starts a second player after 5 s without giving up on the first', async () => {
    vi.useFakeTimers();
    const target = host();
    const { api, players } = replacingApi();
    const pending = mountYouTubePlayer(target, 'abc123', { api });

    await vi.advanceTimersByTimeAsync(4_999);
    expect(players).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(players).toHaveLength(2);
    expect(players[1]?.target).not.toBe(players[0]?.target);
    expect(players[0]?.instance.destroy).not.toHaveBeenCalled();

    // A slow load still wins: nothing it had fetched is thrown away.
    players[0]?.events.onReady();
    const adapter = await pending;
    await adapter.play();
    expect(players[0]?.instance.playVideo).toHaveBeenCalledOnce();
    expect(players[1]?.instance.destroy).toHaveBeenCalledOnce();
    expect(frames(target)).toEqual([players[0]?.iframe]);
    expect(target.children).toHaveLength(1);
  });

  it('takes the second player when it is ready first', async () => {
    vi.useFakeTimers();
    const target = host();
    const { api, players } = replacingApi();
    const pending = mountYouTubePlayer(target, 'abc123', { api });
    await vi.advanceTimersByTimeAsync(5_000);

    players[1]?.events.onReady();
    const adapter = await pending;
    await adapter.play();
    expect(players[1]?.instance.playVideo).toHaveBeenCalledOnce();
    expect(players[0]?.instance.destroy).toHaveBeenCalledOnce();
    expect(frames(target)).toEqual([players[1]?.iframe]);

    // The loser stays silent.
    players[0]?.events.onReady();
    players[0]?.events.onError({ data: 5 });
    expect(players[0]?.instance.unloadModule).not.toHaveBeenCalled();
  });

  it('destroys the loser when both players are ready in the same tick', async () => {
    vi.useFakeTimers();
    const target = host();
    const { api, players } = replacingApi();
    const pending = mountYouTubePlayer(target, 'abc123', { api });
    await vi.advanceTimersByTimeAsync(5_000);

    players[0]?.events.onReady();
    players[1]?.events.onReady();
    await pending;
    await vi.advanceTimersByTimeAsync(0);

    expect(players[0]?.instance.destroy).not.toHaveBeenCalled();
    expect(players[1]?.instance.destroy).toHaveBeenCalledOnce();
    expect(frames(target)).toEqual([players[0]?.iframe]);
  });

  it('gives up at once when aborted while the API script loads', async () => {
    const abort = new AbortController();
    const pending = mountYouTubePlayer(host(), 'abc123', {
      // A script that never arrives.
      loadApi: () => new Promise<never>(() => undefined),
      signal: abort.signal,
    });

    abort.abort();

    await expect(pending).rejects.toThrow('aborted');
  });

  it('gives each attempt 15 s, then fails', async () => {
    vi.useFakeTimers();
    const { api, players } = replacingApi();
    const settled = expect(
      mountYouTubePlayer(host(), 'abc123', { api }),
    ).rejects.toThrow('timed out');

    await vi.advanceTimersByTimeAsync(15_000);
    expect(players[0]?.instance.destroy).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(4_999);
    expect(players[1]?.instance.destroy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await settled;
    expect(players).toHaveLength(2);
    expect(players[1]?.instance.destroy).toHaveBeenCalledOnce();
  });

  it('retries a failed API load', async () => {
    const { api, players } = replacingApi();
    const loadApi = vi
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValue(api);
    const pending = mountYouTubePlayer(host(), 'abc123', { loadApi });
    await vi.waitFor(() => expect(players).toHaveLength(1));
    players[0]?.events.onReady();
    await expect(pending).resolves.toBeDefined();
    expect(loadApi).toHaveBeenCalledTimes(2);
  });

  it('appends a fresh API script when the first one stalls', async () => {
    vi.useFakeTimers();
    const append = vi
      .spyOn(document.head, 'appendChild')
      .mockImplementation(((node: Node) => node) as never);
    try {
      const settled = expect(
        mountYouTubePlayer(host(), 'abc123'),
      ).rejects.toThrow('timed out');
      await vi.advanceTimersByTimeAsync(8_000);
      expect(append).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(15_000);
      await settled;
      expect(append).toHaveBeenCalledTimes(2);
    } finally {
      append.mockRestore();
    }
  });

  it('never retries a player error code', async () => {
    const { api, players } = replacingApi();
    const pending = mountYouTubePlayer(host(), 'abc123', { api });
    await vi.waitFor(() => expect(players).toHaveLength(1));
    players[0]?.events.onError({ data: 101 });
    await expect(pending).rejects.toMatchObject({ code: 101 });
    expect(players).toHaveLength(1);
  });

  it.each([
    ['first', 1_000, 1],
    ['second', 9_000, 2],
  ])('cleans up when aborted during the %s attempt', async (_, at, count) => {
    vi.useFakeTimers();
    const target = host();
    const { api, players } = replacingApi();
    const abort = new AbortController();
    const settled = expect(
      mountYouTubePlayer(target, 'abc123', { api, signal: abort.signal }),
    ).rejects.toThrow('aborted');

    await vi.advanceTimersByTimeAsync(at);
    abort.abort();
    await settled;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(players).toHaveLength(count);
    expect(players[count - 1]?.instance.destroy).toHaveBeenCalledOnce();
    expect(target.children).toHaveLength(0);
  });
});

/** The same player taking another video (mobile spec §6.3, auto-next). */
describe('a change of video in the same player', () => {
  async function loaded(named: boolean) {
    const fake = fakeApi();
    const loadVideoById = vi.fn();
    const cueVideoById = vi.fn();
    const video = { video_id: 'abc123' };
    Object.assign(fake.instance, {
      loadVideoById,
      cueVideoById,
      ...(named ? { getVideoData: () => ({ ...video }) } : {}),
    });
    const driver = await createYouTubePlayerDriver(
      document.createElement('div'),
      'abc123',
      { api: fake.api },
    );
    return { ...fake, driver, video, loadVideoById, cueVideoById };
  }

  it('cues it, without playing, when asked to', async () => {
    const { driver, loadVideoById, cueVideoById } = await loaded(true);

    driver.load?.('nextVideo01', 12, false);

    expect(cueVideoById).toHaveBeenCalledExactlyOnceWith('nextVideo01', 12);
    expect(loadVideoById).not.toHaveBeenCalled();
    expect(driver.getPlayerState()).toBe(-1);
  });

  it('loads it from the given second and unloads captions again', async () => {
    vi.useFakeTimers();
    try {
      const { driver, loadVideoById, instance, fireStateChange } =
        await loaded(true);
      await vi.advanceTimersByTimeAsync(6_000);
      instance.unloadModule.mockClear();

      driver.load?.('nextVideo01', 12);

      expect(loadVideoById).toHaveBeenCalledExactlyOnceWith('nextVideo01', 12);
      expect(instance.unloadModule).toHaveBeenCalledWith('captions');
      instance.unloadModule.mockClear();
      fireStateChange(1);
      await vi.advanceTimersByTimeAsync(4_000);
      // The state change and two repeats of the playing video.
      expect(instance.unloadModule.mock.calls).toEqual([
        ['captions'],
        ['captions'],
        ['captions'],
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports nothing of the last video until the new one is there', async () => {
    const { driver, video, fireStateChange } = await loaded(true);
    const states: number[] = [];
    driver.subscribeState((state) => states.push(state));

    driver.load?.('nextVideo01', 12);

    // The player still answers for the last video.
    expect([
      driver.getCurrentTime(),
      driver.getDuration(),
      driver.getPlayerState(),
    ]).toEqual([12, 0, -1]);
    fireStateChange(0);
    expect(states).toEqual([]);

    video.video_id = 'nextVideo01';
    expect([
      driver.getCurrentTime(),
      driver.getDuration(),
      driver.getPlayerState(),
    ]).toEqual([1.5, 10, 1]);
    fireStateChange(1);
    expect(states).toEqual([1]);
  });

  it('goes by the unstarted event when the player names no video', async () => {
    const { driver, fireStateChange } = await loaded(false);
    const states: number[] = [];
    driver.subscribeState((state) => states.push(state));

    driver.load?.('nextVideo01', 0);
    fireStateChange(0);
    expect(driver.getPlayerState()).toBe(-1);
    fireStateChange(-1);
    fireStateChange(1);

    expect(states).toEqual([-1, 1]);
    expect(driver.getDuration()).toBe(10);
  });

  it('does not hand the last video its error', async () => {
    const { driver, fireError } = await loaded(true);
    fireError(150);

    driver.load?.('nextVideo01', 0);
    const errors: number[] = [];
    driver.subscribeError((code) => errors.push(code));
    expect(errors).toEqual([]);

    // The new one's own error ends the wait for it.
    fireError(101);
    expect(errors).toEqual([101]);
    expect(driver.getDuration()).toBe(10);
  });
});
