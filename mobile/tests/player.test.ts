import { describe, expect, it, vi } from 'vitest';
import {
  createPlayerAdapter,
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

  it('clamps seeks to zero, never to the reported duration', () => {
    // During an ad the duration is the ad's; the player itself stops at the end.
    const d = driver({ getDuration: () => 15 });
    const player = createPlayerAdapter(d);

    player.seekTo(-500);
    player.seekTo(999_000);

    expect(d.seekTo).toHaveBeenNthCalledWith(1, 0);
    expect(d.seekTo).toHaveBeenNthCalledWith(2, 999);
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

  it('rejects play when the driver throws', async () => {
    const play = vi.fn(() => {
      throw new Error('not ready');
    });
    const player = createPlayerAdapter(driver({ play }));

    await expect(player.play()).rejects.toThrow('not ready');
  });

  it('destroys the driver once', () => {
    const destroy = vi.fn();
    const player = createPlayerAdapter(driver({ destroy }));

    player.destroy();
    player.destroy();

    expect(destroy).toHaveBeenCalledOnce();
  });
});

describe('switchVideo', () => {
  it('loads the video in the same driver and retires the old adapter', () => {
    const listeners = new Set<(state: number) => void>();
    const d = driver({
      load: vi.fn(),
      subscribeState: (cb) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
    });
    const first = createPlayerAdapter(d);
    const heard = vi.fn();
    first.onStateChange(heard);

    const next = first.switchVideo?.('nextVideo01', 12_500);

    expect(d.load).toHaveBeenCalledExactlyOnceWith('nextVideo01', 12.5, true);
    expect(listeners.size).toBe(0);
    // Whoever still holds it can neither read nor drive the new video.
    void first.play();
    first.pause();
    first.seekTo(1_000);
    first.setRate(2);
    first.destroy();
    expect(d.play).not.toHaveBeenCalled();
    expect(d.pause).not.toHaveBeenCalled();
    expect(d.seekTo).not.toHaveBeenCalled();
    expect(d.setPlaybackRate).not.toHaveBeenCalled();
    expect(d.destroy).not.toHaveBeenCalled();
    expect([first.getState(), first.getTimeMs(), first.getDurationMs()]).toEqual(
      [-1, 0, 0],
    );
    expect(next?.getTimeMs()).toBe(12_345);
    next?.destroy();
    expect(d.destroy).toHaveBeenCalledOnce();
  });

  it('only cues the video when it is not to play', () => {
    const d = driver({ load: vi.fn() });

    createPlayerAdapter(d).switchVideo?.('nextVideo01', 0, false);

    expect(d.load).toHaveBeenCalledExactlyOnceWith('nextVideo01', 0, false);
  });

  it('is not offered by a driver that cannot load', () => {
    expect(createPlayerAdapter(driver()).switchVideo).toBeUndefined();
  });
});
