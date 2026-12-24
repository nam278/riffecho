import { MIN_RATE, MAX_RATE } from '@riff/lib/loop';

export type PlayerDriver = {
  play(): void;
  pause(): void;
  seekTo(seconds: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setPlaybackRate(rate: number): void;
  subscribeState(cb: (state: number) => void): () => void;
  subscribeError(cb: (code: number) => void): () => void;
  /** Take another video in the same player, at this second; played or cued. */
  load?(videoId: string, startSeconds: number, play?: boolean): void;
  destroy(): void;
};

export type PlayerAdapter = {
  /** Rejects when the underlying driver throws synchronously. */
  play(): Promise<void>;
  pause(): void;
  seekTo(ms: number): void;
  setRate(rate: number): void;
  getTimeMs(): number;
  getDurationMs(): number;
  /** Raw player state (YT codes: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued). */
  getState(): number;
  isPaused(): boolean;
  onStateChange(cb: (state: number) => void): () => void;
  onError(cb: (code: number) => void): () => void;
  /**
   * Take another video in the same player, so it can start with the app in
   * the background. `play` false only cues it. Returns the new video's
   * adapter; this one is done with and neither reads nor drives the player
   * again.
   */
  switchVideo?(videoId: string, startMs: number, play?: boolean): PlayerAdapter;
  destroy(): void;
};

const PLAYING = 1;
const UNSTARTED = -1;

export function createPlayerAdapter(driver: PlayerDriver): PlayerAdapter {
  let destroyed = false;
  /** Another adapter has the player now. */
  let retired = false;
  const subscriptions = new Set<() => void>();

  function subscribe(start: () => () => void): () => void {
    if (retired) return () => undefined;
    const stop = start();
    subscriptions.add(stop);
    return () => {
      subscriptions.delete(stop);
      stop();
    };
  }

  function seekTo(ms: number): void {
    if (retired) return;
    // No upper clamp: during an ad the duration is the ad's, and the player
    // already stops at the end of the video.
    driver.seekTo(Math.max(ms, 0) / 1000);
  }

  const getState = () => (retired ? UNSTARTED : driver.getPlayerState());

  const adapter: PlayerAdapter = {
    async play() {
      if (!retired) driver.play();
    },
    pause() {
      if (!retired) driver.pause();
    },
    seekTo,
    setRate(rate) {
      if (retired) return;
      driver.setPlaybackRate(Math.min(Math.max(rate, MIN_RATE), MAX_RATE));
    },
    getTimeMs() {
      return retired ? 0 : Math.round(driver.getCurrentTime() * 1000);
    },
    getDurationMs() {
      return retired ? 0 : Math.round(driver.getDuration() * 1000);
    },
    getState,
    isPaused() {
      return getState() !== PLAYING;
    },
    onStateChange(cb) {
      return subscribe(() => driver.subscribeState(cb));
    },
    onError(cb) {
      return subscribe(() => driver.subscribeError(cb));
    },
    destroy() {
      if (destroyed || retired) return;
      destroyed = true;
      driver.destroy();
    },
  };
  if (driver.load !== undefined) {
    adapter.switchVideo = (videoId, startMs, play = true) => {
      retired = true;
      for (const stop of subscriptions) stop();
      subscriptions.clear();
      driver.load?.(videoId, Math.max(startMs, 0) / 1000, play);
      return createPlayerAdapter(driver);
    };
  }
  return adapter;
}
