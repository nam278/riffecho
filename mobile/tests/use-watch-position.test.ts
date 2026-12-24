// @vitest-environment happy-dom
/**
 * Where Xem is in a video without sentences (mobile spec §6.3): saved
 * sparsely, on every way out, and never off an ad's clock.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const background = vi.hoisted(() => new Set<() => void>());
vi.mock('@/platform/app-lifecycle', () => ({
  onAppBackground: (handler: () => void) => {
    background.add(handler);
    return () => background.delete(handler);
  },
}));

import type { PlayerAdapter } from '@/platform/player';
import { useWatchPosition } from '@/state/use-watch-position';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const DURATION = 600_000;
const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;

/** A player whose clock runs with the fake timers while it plays. */
function fakeAdapter() {
  const listeners = new Set<(state: number) => void>();
  const media = { state: 5, at: 0, since: 0, duration: DURATION };
  const time = () =>
    media.state === PLAYING ? media.at + (Date.now() - media.since) : media.at;
  const adapter = {
    getTimeMs: vi.fn(time),
    getDurationMs: () => media.duration,
    getState: () => media.state,
    onStateChange: (cb: (state: number) => void) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  } as unknown as PlayerAdapter;
  const set = (state: number, at = time()) => {
    media.at = at;
    media.since = Date.now();
    media.state = state;
    act(() => {
      for (const cb of [...listeners]) cb(state);
    });
  };
  return { adapter, media, set };
}

let root: Root;
let player: ReturnType<typeof fakeAdapter>;
let save: ReturnType<typeof vi.fn<(positionMs: number) => Promise<void>>>;
let flush: () => Promise<void>;

function Probe({ enabled }: { enabled: boolean }) {
  flush = useWatchPosition({
    adapter: player.adapter,
    durationMs: DURATION,
    enabled,
    save,
  });
  return null;
}

const render = (enabled = true) =>
  act(() => root.render(createElement(Probe, { enabled })));
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const saved = () => save.mock.calls.map(([positionMs]) => positionMs);

beforeEach(() => {
  vi.useFakeTimers();
  background.clear();
  player = fakeAdapter();
  save = vi.fn(async () => undefined);
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe('useWatchPosition', () => {
  it('saves every 5 s while playing, not on every tick', () => {
    render();
    player.set(PLAYING, 0);
    advance(16_000);

    expect(saved()).toEqual([5_000, 10_000, 15_000]);
  });

  it('saves at once on pause, then stops looking', () => {
    render();
    player.set(PLAYING, 0);
    advance(2_300);
    player.set(PAUSED);
    const looks = vi.mocked(player.adapter.getTimeMs).mock.calls.length;
    advance(60_000);

    expect(saved()).toEqual([2_300]);
    expect(player.adapter.getTimeMs).toHaveBeenCalledTimes(looks);
  });

  it('saves the end of a finished video', () => {
    render();
    player.set(PLAYING, DURATION - 1_000);
    player.set(ENDED, DURATION);

    expect(saved()).toEqual([DURATION]);
  });

  it('saves the last place seen on leaving, without asking the player again', () => {
    render();
    player.set(PLAYING, 0);
    advance(2_000);
    player.media.duration = 0;
    player.media.at = 0;
    render(false);

    expect(saved()).toEqual([2_000]);
  });

  it('saves on going to the background and keeps up while it plays on', () => {
    render();
    player.set(PLAYING, 0);
    advance(1_200);
    act(() => {
      for (const handler of [...background]) handler();
    });
    expect(saved()).toEqual([1_200]);
    advance(6_000);

    expect(saved().at(-1)).toBeGreaterThan(5_000);
  });

  it('hands out the current place on demand', async () => {
    render();
    player.set(PLAYING, 0);
    advance(1_400);
    await act(() => flush());

    expect(saved()).toEqual([1_400]);
  });

  it('never takes the clock of an ad', () => {
    render();
    player.set(PLAYING, 100_000);
    advance(2_000);
    player.media.duration = 15_000;
    player.set(PLAYING, 0);
    advance(8_000);
    player.set(PAUSED);

    expect(saved().every((positionMs) => positionMs >= 100_000)).toBe(true);
  });

  it('saves nothing before the video has played', () => {
    render();
    player.set(PAUSED, 0);
    act(() => {
      for (const handler of [...background]) handler();
    });
    render(false);

    expect(saved()).toEqual([]);
  });

  it('does nothing while switched off', () => {
    render(false);
    player.set(PLAYING, 0);
    advance(20_000);

    expect(saved()).toEqual([]);
  });
});
