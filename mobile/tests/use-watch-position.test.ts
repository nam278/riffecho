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
  platformName: () => 'web',
  onAppBackground: (handler: () => void) => {
    background.add(handler);
    return () => background.delete(handler);
  },
}));

import type { PlayerAdapter } from '@/platform/player';
import { doubtDuration, proveDuration } from '@/state/stored-duration';
import { useWatchPosition } from '@/state/use-watch-position';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const DURATION = 600_000;
const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;
const UNSTARTED = -1;
const AD = 15_000;

/** A player whose clock runs with the fake timers while it plays. */
function fakeAdapter() {
  const listeners = new Set<(state: number) => void>();
  /** `seekLag`: how long a seek takes to show on the clock. */
  const media = { state: 5, at: 0, since: 0, duration: DURATION, seekLag: 0 };
  const time = () =>
    media.state === PLAYING ? media.at + (Date.now() - media.since) : media.at;
  const adapter = {
    getTimeMs: vi.fn(time),
    getDurationMs: () => media.duration,
    getState: () => media.state,
    seekTo: vi.fn((ms: number) => {
      const land = () => {
        media.at = ms;
        media.since = Date.now();
      };
      if (media.seekLag === 0) land();
      else if (Number.isFinite(media.seekLag)) setTimeout(land, media.seekLag);
    }),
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
let save: ReturnType<
  typeof vi.fn<(videoId: string, positionMs: number) => Promise<void>>
>;
let videoId: string;
let flush: () => Promise<void>;

type ProbeProps = { enabled: boolean; resumeMs: number };

function Probe({ enabled, resumeMs }: ProbeProps) {
  flush = useWatchPosition({
    adapter: player.adapter,
    videoId,
    durationMs: DURATION,
    resumeMs,
    enabled,
    save,
  });
  return null;
}

const render = (enabled = true, resumeMs = 0) =>
  act(() => root.render(createElement(Probe, { enabled, resumeMs })));
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const saved = () => save.mock.calls.map(([, positionMs]) => positionMs);

beforeEach(() => {
  vi.useFakeTimers();
  background.clear();
  player = fakeAdapter();
  save = vi.fn(async () => undefined);
  videoId = 'first-video';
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

  it('goes by the length the player proved over the stored one', () => {
    player.media.duration = 300_000;
    doubtDuration(player.adapter);
    proveDuration(player.adapter, 300_000, DURATION);
    render();
    player.set(PLAYING, 100_000);
    player.set(PAUSED);

    expect(saved()).toEqual([100_000]);
  });

  it('keeps to the stored length while it is only doubted', () => {
    player.media.duration = 300_000;
    render();
    player.set(PLAYING, 100_000);
    doubtDuration(player.adapter);
    advance(6_000);
    player.set(PAUSED);

    expect(saved()).toEqual([]);
  });

  it('writes a place to the video it was read from', () => {
    render();
    player.set(PLAYING, 100_000);
    advance(2_000);
    videoId = 'second-video';
    render();

    expect(save.mock.calls).toEqual([['first-video', 102_000]]);
  });

  /** A pre-roll, then the video itself takes its place in the player. */
  function preRoll(state: number, at: number) {
    player.media.duration = AD;
    player.set(PLAYING, 0);
    advance(5_000);
    player.media.duration = DURATION;
    player.set(state, at);
  }

  it('does not count an ad as the video having played', () => {
    render(true, 185_000);
    preRoll(UNSTARTED, 0);
    advance(10_000);
    render(false, 185_000);

    expect(saved()).toEqual([]);
  });

  it('sends the resume seek again when the video starts over after an ad', () => {
    render(true, 185_000);
    preRoll(PLAYING, 0);
    advance(6_000);
    player.set(PAUSED);

    expect(vi.mocked(player.adapter.seekTo).mock.calls).toEqual([[185_000]]);
    expect(saved().every((positionMs) => positionMs >= 185_000)).toBe(true);
    expect(saved().length).toBeGreaterThan(0);
  });

  it('keeps the saved place through a pre-roll of minutes', () => {
    render(true, 185_000);
    player.media.duration = AD;
    player.set(PLAYING, 0);
    advance(5_000);
    // Xem gives up on the stored length after 90 s of this.
    doubtDuration(player.adapter);
    advance(100_000);
    player.set(PAUSED);
    expect(saved()).toEqual([]);

    player.media.duration = DURATION;
    player.set(PLAYING, 0);
    advance(6_000);

    expect(vi.mocked(player.adapter.seekTo).mock.calls).toEqual([[185_000]]);
    expect(saved().every((positionMs) => positionMs >= 185_000)).toBe(true);
    expect(saved().length).toBeGreaterThan(0);
  });

  it('waits for a resume seek that lands late', () => {
    player.media.seekLag = 3_000;
    render(true, 185_000);
    preRoll(PLAYING, 0);
    advance(2_000);
    player.set(PAUSED);
    expect(saved()).toEqual([]);

    player.set(PLAYING);
    advance(8_000);
    player.set(PAUSED);

    expect(saved().every((positionMs) => positionMs >= 185_000)).toBe(true);
    expect(saved().length).toBeGreaterThan(0);
  });

  it('goes by the clock again when the seek never lands', () => {
    player.media.seekLag = Infinity;
    render(true, 185_000);
    preRoll(PLAYING, 0);
    advance(20_000);
    player.set(PAUSED);

    expect(saved().at(-1)).toBeGreaterThan(5_000);
    expect(saved().at(-1)).toBeLessThan(185_000);
  });

  it('leaves the video alone when the resume seek held through the ad', () => {
    render(true, 185_000);
    preRoll(PLAYING, 185_000);
    advance(3_000);

    expect(player.adapter.seekTo).not.toHaveBeenCalled();
  });

  it('does not seek a video that starts near 0 with no ad before it', () => {
    render(true, 185_000);
    player.set(PLAYING, 0);
    advance(3_000);

    expect(player.adapter.seekTo).not.toHaveBeenCalled();
  });

  it('does not seek again for a mid-roll', () => {
    render(true, 185_000);
    player.set(PLAYING, 185_000);
    advance(2_000);
    preRoll(PLAYING, 0);
    advance(3_000);

    expect(player.adapter.seekTo).not.toHaveBeenCalled();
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
