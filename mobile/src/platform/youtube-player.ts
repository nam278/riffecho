import {
  createPlayerAdapter,
  type PlayerAdapter,
  type PlayerDriver,
} from './player';

export type YouTubePlayerInstance = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setPlaybackRate(rate: number): void;
  unloadModule?(name: string): void;
  loadVideoById?(videoId: string, startSeconds: number): void;
  cueVideoById?(videoId: string, startSeconds: number): void;
  getVideoData?(): { video_id?: string } | undefined;
  addEventListener(
    event: string,
    cb: (event: { data: number }) => void,
  ): void;
  destroy(): void;
};

export type YouTubeApi = {
  Player: new (
    element: HTMLElement,
    options: unknown,
  ) => YouTubePlayerInstance;
};

export type YouTubeDriverOptions = {
  api?: YouTubeApi;
  loadApi?: (timeoutMs: number) => Promise<YouTubeApi>;
  /** Abort an in-flight mount (the screen unmounted). */
  signal?: AbortSignal;
  /**
   * Ask YouTube to start playback on load (`autoplay: 1`). Only set
   * when the video is opened into Xem — the WebView may still refuse
   * audible autoplay, in which case the player stays cued/paused.
   */
  autoplay?: boolean;
  /** Page origin to pass to YouTube; defaults to the page origin, `null` omits it. */
  origin?: string | null;
  /** Fail the mount if it is not ready within this long, API load included (network loss must not hang forever). */
  mountTimeoutMs?: number;
};

const DEFAULT_MOUNT_TIMEOUT_MS = 15_000;
/** Mobile spec §8.2: a short first API load, then one retry with the full wait. */
const FIRST_API_TIMEOUT_MS = 8_000;
/** No ready player after this long: start a second one beside the first. */
const SECOND_PLAYER_DELAY_MS = 5_000;
/** The captions module can paint after `onApiChange`; unload again. */
const CAPTION_UNLOAD_DELAYS_MS = [250, 1_000, 2_500];
/** It can also load in the middle of a long pass, with no event at all. */
const CAPTION_REPEAT_MS = 2_000;
/**
 * And after a mount or a stop: a cold start's module can finish loading on the
 * paused frame, so the repeat runs this much longer and ends.
 */
const CAPTION_SETTLE_MS = 5_000;
const PLAYING = 1;
const BUFFERING = 3;
const UNSTARTED = -1;

/** A timeout or a failed API load: worth one more attempt. */
export class YouTubeLoadError extends Error {}

/** The IFrame player reported an error before it became ready. */
export class YouTubeMountError extends Error {
  readonly code: number;

  constructor(code: number) {
    super(`YouTube player error ${code}`);
    this.name = 'YouTubeMountError';
    this.code = code;
  }
}

type YouTubeWindow = Window & {
  YT?: YouTubeApi;
  onYouTubeIframeAPIReady?: () => void;
};

let apiPromise: Promise<YouTubeApi> | null = null;

/** Load the official IFrame API once; resolves with `window.YT`. */
export function loadYouTubeApi(
  timeoutMs = DEFAULT_MOUNT_TIMEOUT_MS,
): Promise<YouTubeApi> {
  const scope = window as YouTubeWindow;
  if (scope.YT?.Player) return Promise.resolve(scope.YT);
  if (apiPromise) return apiPromise;

  const pending = new Promise<YouTubeApi>((resolve, reject) => {
    // A blackholed connection may fire neither onload nor onerror; fail in
    // bounded time so the mount error + retry path can take over.
    const timer = setTimeout(
      () => reject(new Error('Failed to load the YouTube IFrame API (timed out)')),
      timeoutMs,
    );
    const previous = scope.onYouTubeIframeAPIReady;
    scope.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      previous?.();
      if (scope.YT?.Player) {
        resolve(scope.YT);
      } else {
        reject(new Error('YouTube IFrame API loaded without a Player'));
      }
    };

    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Failed to load the YouTube IFrame API'));
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });

  apiPromise = pending;
  return pending;
}

export async function createYouTubePlayerDriver(
  target: HTMLElement,
  videoId: string,
  options: YouTubeDriverOptions = {},
): Promise<PlayerDriver> {
  const { signal } = options;
  if (signal?.aborted) throw new Error('YouTube player mount aborted');
  const timeoutMs = options.mountTimeoutMs ?? DEFAULT_MOUNT_TIMEOUT_MS;

  let ready!: () => void;
  let fail!: (error: unknown) => void;
  const mounted = new Promise<void>((resolve, reject) => {
    ready = resolve;
    fail = reject;
  });
  // The rejection is observed below; this only covers the gap until then.
  mounted.catch(() => undefined);

  let player: YouTubePlayerInstance | undefined;
  // An error can arrive before anyone subscribes; late subscribers get it.
  let lastError: number | null = null;
  // Set once the player is given up on: its late events must do nothing.
  let dead = false;
  let captionTimers: ReturnType<typeof setTimeout>[] = [];
  let captionRepeat: ReturnType<typeof setInterval> | null = null;
  let captionSettle: ReturnType<typeof setTimeout> | undefined;
  let playing = false;
  /**
   * A video loaded over another, until the player is seen to be on it: until
   * then it still answers for the last one.
   */
  let pending: { videoId: string; startSeconds: number } | null = null;
  const arrived = (event?: number): boolean => {
    if (pending === null) return true;
    const reported = player?.getVideoData?.()?.video_id;
    // A player that names no video reports the new one as unstarted first.
    if (reported ? reported === pending.videoId : event === UNSTARTED) {
      pending = null;
    }
    return pending === null;
  };
  const stopCaptionRepeat = () => {
    if (captionRepeat !== null) clearInterval(captionRepeat);
    captionRepeat = null;
    clearTimeout(captionSettle);
  };
  const clearCaptionTimers = () => {
    captionTimers.forEach(clearTimeout);
    captionTimers = [];
    stopCaptionRepeat();
  };
  const unloadCaptions = () => {
    if (dead) return;
    try {
      player?.unloadModule?.('captions');
    } catch {
      // Module may not be loaded yet; the next event retries.
    }
  };
  /** For as long as the video plays. */
  const repeatUnload = () => {
    clearTimeout(captionSettle);
    captionRepeat ??= setInterval(unloadCaptions, CAPTION_REPEAT_MS);
  };
  const repeatUnloadAndEnd = () => {
    repeatUnload();
    captionSettle = setTimeout(() => {
      unloadCaptions();
      stopCaptionRepeat();
    }, CAPTION_SETTLE_MS);
  };
  const followPlayback = (event: { data: number }) => {
    if (dead) return;
    arrived(event.data);
    unloadCaptions();
    // Buffering changes nothing: it sits inside a pass or a stop.
    if (event.data === BUFFERING) return;
    playing = event.data === PLAYING;
    if (playing) repeatUnload();
    else repeatUnloadAndEnd();
  };
  const discard = (error: unknown) => {
    dead = true;
    clearCaptionTimers();
    try {
      player?.destroy();
    } catch {
      // A half-built player may not destroy cleanly — the mount still fails.
    }
    fail(error);
  };

  const playerVars: Record<string, unknown> = {
    autoplay: options.autoplay === true ? 1 : 0,
    // Native captions stay off (see unloadModule in onReady): in Nghe chép
    // the caption track would leak the answer inside the frame, and mobile
    // Xem draws its own in-video subtitle overlay. cc_load_policy alone is
    // not enough — a WebView that previously enabled CC re-renders captions
    // regardless.
    cc_load_policy: 0,
    controls: 1,
    // The app owns fullscreen (fixed stage over the iframe) so the in-video
    // subtitle overlay stays visible; hide YouTube's native fullscreen button
    // (owner request 2026-12-15).
    fs: 0,
    rel: 0,
    modestbranding: 1,
    playsinline: 1,
  };
  if (options.origin !== null) {
    playerVars.origin = options.origin ?? window.location.origin;
  }

  // Loading starts before the mount timer so a stalled script is dropped
  // first and a retry appends a fresh one.
  const loading = options.api
    ? null
    : (options.loadApi ?? loadYouTubeApi)(timeoutMs).catch((error: unknown) => {
        throw new YouTubeLoadError(String(error));
      });
  const mountTimer = setTimeout(
    () => discard(new YouTubeLoadError('YouTube player mount timed out')),
    timeoutMs,
  );
  const onAbort = () => discard(new Error('YouTube player mount aborted'));
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const api =
      options.api ??
      (await Promise.race([
        loading as Promise<YouTubeApi>,
        mounted as Promise<never>,
      ]));
    player = new api.Player(target, {
      // The API replaces `target` with the iframe and fixes its size at
      // mount; percentage sizing lets the wrapper (aspect-video) drive the
      // frame, so collapse/expand resizes instead of leaving black padding.
      width: '100%',
      height: '100%',
      videoId,
      playerVars,
      events: {
        onReady: () => {
          // Older API builds may not expose unloadModule; cc_load_policy
          // above still covers the default case.
          unloadCaptions();
          // Autoplay can report playing before ready.
          if (!dead && !playing) repeatUnloadAndEnd();
          ready();
        },
        onError: (event: { data: number }) => {
          // It is the loaded video's answer.
          pending = null;
          lastError = event.data;
          fail(new YouTubeMountError(event.data));
        },
      },
    });

    // The captions module loads lazily at first play/cue, so unloading at
    // onReady alone can miss it; unload again on every state change, and on
    // onApiChange (fires when a module loads, which can happen later while
    // paused). Cheap and idempotent, so a stored CC-on preference can never
    // surface captions.
    player.addEventListener('onStateChange', followPlayback);
    player.addEventListener('onApiChange', () => {
      if (dead) return;
      unloadCaptions();
      captionTimers.forEach(clearTimeout);
      captionTimers = CAPTION_UNLOAD_DELAYS_MS.map((delayMs) =>
        setTimeout(unloadCaptions, delayMs),
      );
    });

    await mounted;
  } catch (error) {
    clearCaptionTimers();
    throw error;
  } finally {
    clearTimeout(mountTimer);
    signal?.removeEventListener('abort', onAbort);
  }

  const mountedPlayer = player;
  return {
    play: () => mountedPlayer.playVideo(),
    pause: () => mountedPlayer.pauseVideo(),
    seekTo: (seconds) => {
      mountedPlayer.seekTo(seconds, true);
      unloadCaptions();
    },
    getCurrentTime: () =>
      arrived()
        ? mountedPlayer.getCurrentTime()
        : (pending?.startSeconds ?? 0),
    getDuration: () => (arrived() ? mountedPlayer.getDuration() : 0),
    getPlayerState: () =>
      arrived() ? mountedPlayer.getPlayerState() : UNSTARTED,
    setPlaybackRate: (rate) => mountedPlayer.setPlaybackRate(rate),
    subscribeState(cb) {
      let active = true;
      mountedPlayer.addEventListener('onStateChange', (event) => {
        if (active && arrived(event.data)) cb(event.data);
      });
      return () => {
        active = false;
      };
    },
    subscribeError(cb) {
      let active = true;
      mountedPlayer.addEventListener('onError', (event) => {
        if (active) cb(event.data);
      });
      if (lastError !== null) cb(lastError);
      return () => {
        active = false;
      };
    },
    load: (videoId, startSeconds, play = true) => {
      pending = { videoId, startSeconds };
      lastError = null;
      if (play) mountedPlayer.loadVideoById?.(videoId, startSeconds);
      else mountedPlayer.cueVideoById?.(videoId, startSeconds);
      // Its captions module loads lazily, like the first video's.
      unloadCaptions();
      repeatUnloadAndEnd();
    },
    destroy: () => {
      dead = true;
      clearCaptionTimers();
      mountedPlayer.destroy();
    },
  };
}

/** Load the API, once more with a fresh script if the first load fails. */
async function loadApiWithRetry(
  load: (timeoutMs: number) => Promise<YouTubeApi>,
  signal: AbortSignal | undefined,
): Promise<YouTubeApi> {
  const aborted = new Error('YouTube player mount aborted');
  if (signal?.aborted) throw aborted;
  let onAbort = () => undefined as void;
  const gone = new Promise<never>((_, reject) => {
    onAbort = () => reject(aborted);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
  const loading = load(FIRST_API_TIMEOUT_MS)
    .catch(() => {
      if (signal?.aborted) throw aborted;
      return load(DEFAULT_MOUNT_TIMEOUT_MS);
    })
    .catch((error: unknown) => {
      throw new YouTubeLoadError(String(error));
    });
  try {
    return await Promise.race([loading, gone]);
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * The first player after a cold start often never gets its embed (a dead
 * connection), and sometimes only gets it slowly. So a second one is started
 * beside it rather than instead of it: whichever is ready first wins and the
 * other is destroyed. A player error code is the video's answer and ends both.
 */
function mountFirstReady(
  target: HTMLElement,
  videoId: string,
  options: YouTubeDriverOptions,
): Promise<PlayerDriver> {
  return new Promise((resolve, reject) => {
    const attempts: AbortController[] = [];
    let failed = 0;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const abortAll = () => attempts.forEach((attempt) => attempt.abort());
    const settle = () => {
      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abortAll);
    };

    const start = () => {
      clearTimeout(timer);
      const abort = new AbortController();
      attempts.push(abort);
      // The API replaces `slot` with its iframe. `box` stacks the players and
      // stays for the winner: moving an iframe would reload it.
      const box = document.createElement('div');
      box.style.cssText = 'position:absolute;inset:0';
      const slot = document.createElement('div');
      box.append(slot);
      target.append(box);
      createYouTubePlayerDriver(slot, videoId, {
        ...options,
        signal: abort.signal,
        mountTimeoutMs: DEFAULT_MOUNT_TIMEOUT_MS,
      }).then(
        (driver) => {
          if (settled) {
            driver.destroy();
            box.remove();
            return;
          }
          settle();
          attempts.filter((other) => other !== abort).forEach((o) => o.abort());
          resolve(driver);
        },
        (error: unknown) => {
          box.remove();
          if (settled) return;
          failed += 1;
          const retryable =
            error instanceof YouTubeLoadError && !options.signal?.aborted;
          if (retryable && attempts.length < 2) {
            start();
          } else if (!retryable || failed === attempts.length) {
            settle();
            abortAll();
            reject(error);
          }
        },
      );
    };

    options.signal?.addEventListener('abort', abortAll, { once: true });
    target.replaceChildren();
    start();
    if (!settled) timer = setTimeout(start, SECOND_PLAYER_DELAY_MS);
  });
}

export async function mountYouTubePlayer(
  target: HTMLElement,
  videoId: string,
  options: YouTubeDriverOptions = {},
): Promise<PlayerAdapter> {
  const api =
    options.api ??
    (await loadApiWithRetry(
      options.loadApi ?? loadYouTubeApi,
      options.signal,
    ));
  return createPlayerAdapter(
    await mountFirstReady(target, videoId, { ...options, api }),
  );
}
