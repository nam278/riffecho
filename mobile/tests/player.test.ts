import { describe, expect, it, vi } from 'vitest';
import {
  createPlayerAdapter,
  isTimeJump,
  type PlayerDriver,
} from '@/platform/player';

function driver(overrides: Partial<PlayerDriver> = {}): PlayerDriver {
  return {
    play: vi.fn(),
    pause: vi.fn(),
    seekTo: vi.fn(),
    getCurrentTime: () => 12.345,
    getDuration: () => 60,
    getPlayerState: () => 1,
    setPlaybackRate: vi.fn(),
    subscribeState: () => () => {},
    subscribeError: () => () => {},
    destroy: vi.fn(),
    ...overrides,
  };
}

describe('createPlayerAdapter', () => {
  it('converts seconds to whole milliseconds', () => {
    expect(createPlayerAdapter(driver()).getTimeMs()).toBe(12_345);
    expect(createPlayerAdapter(driver()).getDurationMs()).toBe(60_000);
  });

  it('clamps seeks to the media duration and to zero', () => {
    const d = driver();
    const player = createPlayerAdapter(d);

    player.seekTo(-500);
    player.seekTo(999_000);

    expect(d.seekTo).toHaveBeenNthCalledWith(1, 0);
    expect(d.seekTo).toHaveBeenNthCalledWith(2, 60);
  });

  it('leaves the seek unclamped when duration is unknown', () => {
    const d = driver({ getDuration: () => 0 });
    const player = createPlayerAdapter(d);

    player.seekTo(999_000);

    expect(d.seekTo).toHaveBeenCalledWith(999);
  });

  it('clamps playback rate to 0.5..2', () => {    const d = driver();
    const player = createPlayerAdapter(d);

    player.setRate(0.1);
    player.setRate(3);

    expect(d.setPlaybackRate).toHaveBeenNthCalledWith(1, 0.5);
    expect(d.setPlaybackRate).toHaveBeenNthCalledWith(2, 2);
  });

  it('reports paused for every state except playing', () => {
    expect(createPlayerAdapter(driver()).isPaused()).toBe(false);
    expect(
      createPlayerAdapter(driver({ getPlayerState: () => 2 })).isPaused(),
    ).toBe(true);
  });

  it('forwards state and error subscriptions and unsubscribes both', () => {
    const listeners: {
      state?: (state: number) => void;
      error?: (code: number) => void;
    } = {};
    const unsubState = vi.fn();
    const unsubError = vi.fn();
    const player = createPlayerAdapter(
      driver({
        subscribeState: (cb) => {
          listeners.state = cb;
          return unsubState;
        },
        subscribeError: (cb) => {
          listeners.error = cb;
          return unsubError;
        },
      }),
    );
    const onState = vi.fn();
    const onError = vi.fn();

    const offState = player.onStateChange(onState);
    const offError = player.onError(onError);
    listeners.state?.(1);
    listeners.error?.(150);
    offState();
    offError();

    expect(onState).toHaveBeenCalledWith(1);
    expect(onError).toHaveBeenCalledWith(150);
    expect(unsubState).toHaveBeenCalledOnce();
    expect(unsubError).toHaveBeenCalledOnce();
  });

  it('destroys the driver once', () => {
    const destroy = vi.fn();
    const player = createPlayerAdapter(driver({ destroy }));

    player.destroy();
    player.destroy();

    expect(destroy).toHaveBeenCalledOnce();
  });
});

describe('isTimeJump', () => {
  it('flags a forward jump larger than the tolerance', () => {
    expect(isTimeJump(10_000, 14_000)).toBe(true);
  });

  it('ignores normal playback progress and small seeks', () => {
    expect(isTimeJump(10_000, 10_500)).toBe(false);
    expect(isTimeJump(10_000, 9_000)).toBe(false);
  });
});
