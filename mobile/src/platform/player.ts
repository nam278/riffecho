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
  destroy(): void;
};

export type PlayerAdapter = {
  play(): Promise<void>;
  pause(): void;
  seekTo(ms: number): void;
  setRate(rate: number): void;
  getTimeMs(): number;
  getDurationMs(): number;
  isPaused(): boolean;
  onStateChange(cb: (state: number) => void): () => void;
  onError(cb: (code: number) => void): () => void;
  destroy(): void;
};

const PLAYING = 1;

export function createPlayerAdapter(driver: PlayerDriver): PlayerAdapter {
  let destroyed = false;

  function seekTo(ms: number): void {
    const durationMs = driver.getDuration() * 1000;
    const maxMs = durationMs > 0 ? durationMs : Number.POSITIVE_INFINITY;
    const clamped = Math.min(Math.max(ms, 0), maxMs);
    driver.seekTo(clamped / 1000);
  }

  return {
    async play() {
      driver.play();
    },
    pause() {
      driver.pause();
    },
    seekTo,
    setRate(rate) {
      driver.setPlaybackRate(Math.min(Math.max(rate, MIN_RATE), MAX_RATE));
    },
    getTimeMs() {
      return Math.round(driver.getCurrentTime() * 1000);
    },
    getDurationMs() {
      return Math.round(driver.getDuration() * 1000);
    },
    isPaused() {
      return driver.getPlayerState() !== PLAYING;
    },
    onStateChange(cb) {
      return driver.subscribeState(cb);
    },
    onError(cb) {
      return driver.subscribeError(cb);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      driver.destroy();
    },
  };
}

export function isTimeJump(
  previousMs: number,
  nextMs: number,
  toleranceMs = 1_500,
): boolean {
  return nextMs - previousMs > toleranceMs;
}
