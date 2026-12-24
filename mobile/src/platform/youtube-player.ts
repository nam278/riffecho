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
  loadApi?: () => Promise<YouTubeApi>;
  /**
   * Ask YouTube to start playback on load (`autoplay: 1`). Only set
   * when the video is opened into Xem — the WebView may still refuse
   * audible autoplay, in which case the player stays cued/paused.
   */
  autoplay?: boolean;
  /** Page origin to pass to YouTube; defaults to the page origin, `null` omits it. */
  origin?: string | null;
  /** Fail the mount if neither onReady nor onError fires within this long (network loss after iframe creation must not hang forever). */
  mountTimeoutMs?: number;
};

const DEFAULT_MOUNT_TIMEOUT_MS = 15_000;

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
export function loadYouTubeApi(): Promise<YouTubeApi> {
  const scope = window as YouTubeWindow;
  if (scope.YT?.Player) return Promise.resolve(scope.YT);
  if (apiPromise) return apiPromise;

  const pending = new Promise<YouTubeApi>((resolve, reject) => {
    // A blackholed connection may fire neither onload nor onerror; fail in
    // bounded time so the mount error + retry path can take over.
    const timer = setTimeout(
      () => reject(new Error('Failed to load the YouTube IFrame API (timed out)')),
      DEFAULT_MOUNT_TIMEOUT_MS,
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
  const api = options.api ?? (await (options.loadApi ?? loadYouTubeApi)());

  let ready!: () => void;
  let fail!: (error: unknown) => void;
  const mounted = new Promise<void>((resolve, reject) => {
    ready = resolve;
    fail = reject;
  });

  let player!: YouTubePlayerInstance;
  const mountTimer = setTimeout(() => {
    try {
      player?.destroy();
    } catch {
      // Player may not exist yet (constructor threw) — the mount still fails.
    }
    fail(new Error('YouTube player mount timed out'));
  }, options.mountTimeoutMs ?? DEFAULT_MOUNT_TIMEOUT_MS);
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

  try {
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
          clearTimeout(mountTimer);
          try {
            player.unloadModule?.('captions');
          } catch {
            // Older API builds may not expose unloadModule; cc_load_policy
            // above still covers the default case.
          }
          ready();
        },
        onError: (event: { data: number }) => {
          clearTimeout(mountTimer);
          fail(new YouTubeMountError(event.data));
        },
      },
    });
  } catch (error) {
    clearTimeout(mountTimer);
    fail(error);
  }

  // The captions module loads lazily at first play/cue, so unloading at
  // onReady alone can miss it; unload again on every state change, and on
  // onApiChange (fires when a module loads, which can happen later while
  // paused). Cheap and idempotent, so a stored CC-on preference can never
  // surface captions. Optional chaining: when the constructor threw,
  // `player` is undefined and the mount must reject with that error instead
  // of a masking TypeError.
  const unloadCaptions = () => {
    try {
      player.unloadModule?.('captions');
    } catch {
      // Module may not be loaded yet; the next event retries.
    }
  };
  player?.addEventListener('onStateChange', unloadCaptions);
  player?.addEventListener('onApiChange', unloadCaptions);

  await mounted;

  return {
    play: () => player.playVideo(),
    pause: () => player.pauseVideo(),
    seekTo: (seconds) => player.seekTo(seconds, true),
    getCurrentTime: () => player.getCurrentTime(),
    getDuration: () => player.getDuration(),
    getPlayerState: () => player.getPlayerState(),
    setPlaybackRate: (rate) => player.setPlaybackRate(rate),
    subscribeState(cb) {
      let active = true;
      player.addEventListener('onStateChange', (event) => {
        if (active) cb(event.data);
      });
      return () => {
        active = false;
      };
    },
    subscribeError(cb) {
      let active = true;
      player.addEventListener('onError', (event) => {
        if (active) cb(event.data);
      });
      return () => {
        active = false;
      };
    },
    destroy: () => player.destroy(),
  };
}

export async function mountYouTubePlayer(
  target: HTMLElement,
  videoId: string,
  options: YouTubeDriverOptions = {},
): Promise<PlayerAdapter> {
  return createPlayerAdapter(
    await createYouTubePlayerDriver(target, videoId, options),
  );
}
