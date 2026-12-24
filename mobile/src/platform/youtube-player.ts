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
/** Mobile spec §8.2: a short first try, then one retry with the full wait. */
const FIRST_MOUNT_TIMEOUT_MS = 8_000;
/** The captions module can paint after `onApiChange`; unload again. */
const CAPTION_UNLOAD_DELAYS_MS = [250, 1_000, 2_500];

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
  // Set once the player is given up on: its late events must do nothing.
  let dead = false;
  let captionTimers: ReturnType<typeof setTimeout>[] = [];
  const clearCaptionTimers = () => {
    captionTimers.forEach(clearTimeout);
    captionTimers = [];
  };
  const unloadCaptions = () => {
    if (dead) return;
    try {
      player?.unloadModule?.('captions');
    } catch {
      // Module may not be loaded yet; the next event retries.
    }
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
          ready();
        },
        onError: (event: { data: number }) => {
          fail(new YouTubeMountError(event.data));
        },
      },
    });

    // The captions module loads lazily at first play/cue, so unloading at
    // onReady alone can miss it; unload again on every state change, and on
    // onApiChange (fires when a module loads, which can happen later while
    // paused). Cheap and idempotent, so a stored CC-on preference can never
    // surface captions.
    player.addEventListener('onStateChange', unloadCaptions);
    player.addEventListener('onApiChange', () => {
      if (dead) return;
      unloadCaptions();
      clearCaptionTimers();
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
    seekTo: (seconds) => mountedPlayer.seekTo(seconds, true),
    getCurrentTime: () => mountedPlayer.getCurrentTime(),
    getDuration: () => mountedPlayer.getDuration(),
    getPlayerState: () => mountedPlayer.getPlayerState(),
    setPlaybackRate: (rate) => mountedPlayer.setPlaybackRate(rate),
    subscribeState(cb) {
      let active = true;
      mountedPlayer.addEventListener('onStateChange', (event) => {
        if (active) cb(event.data);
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
      return () => {
        active = false;
      };
    },
    destroy: () => {
      dead = true;
      clearCaptionTimers();
      mountedPlayer.destroy();
    },
  };
}

/**
 * Mount into a fresh child of `target` (the API replaces the element it is
 * given, and `target` must stay in the page). A timeout or API load failure
 * gets one retry; a player error code does not.
 */
export async function mountYouTubePlayer(
  target: HTMLElement,
  videoId: string,
  options: YouTubeDriverOptions = {},
): Promise<PlayerAdapter> {
  const attempt = async (mountTimeoutMs: number) => {
    const slot = document.createElement('div');
    target.replaceChildren(slot);
    try {
      return await createYouTubePlayerDriver(slot, videoId, {
        ...options,
        mountTimeoutMs,
      });
    } catch (error) {
      // No-op once the API has replaced it with its iframe.
      slot.remove();
      throw error;
    }
  };

  let driver: PlayerDriver;
  try {
    driver = await attempt(FIRST_MOUNT_TIMEOUT_MS);
  } catch (error) {
    if (!(error instanceof YouTubeLoadError)) throw error;
    driver = await attempt(DEFAULT_MOUNT_TIMEOUT_MS);
  }
  return createPlayerAdapter(driver);
}
