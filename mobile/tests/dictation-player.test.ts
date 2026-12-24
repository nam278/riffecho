// @vitest-environment happy-dom
/**
 * One-pass practice playback over the IFrame clock (mobile spec §8.2):
 * `getCurrentTime()` is a cache that keeps the old position for a while
 * after a seek, and the pause on leaving a practice mode must not fire on
 * a plain Xem mount.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createPlayerAdapter,
  type PlayerAdapter,
  type PlayerDriver,
} from '@/platform/player';
import { doubtDuration } from '@/state/stored-duration';
import {
  useDictationPlayer,
  type DictationPlayer,
} from '@/state/use-dictation-player';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

/** Real player state plus the cached copy the IFrame API reads from. */
function laggingPlayer(startMs: number, { seeks = true, state = 2 } = {}) {
  const real = { time: startMs, state, frozen: false, duration: 600_000 };
  const cache = { ...real };
  /** A player that no longer answers `play()`. */
  const options = { deaf: false };
  const later = (apply: () => void) =>
    setTimeout(() => {
      apply();
      Object.assign(cache, real);
    }, 120);
  const clock = setInterval(() => {
    if (real.state === 1 && !real.frozen) real.time += 20;
  }, 20);
  const report = setInterval(() => Object.assign(cache, real), 250);
  const pause = vi.fn(() => {
    later(() => {
      real.state = 2;
    });
  });
  const adapter = {
    play: async () => {
      if (options.deaf) return;
      later(() => {
        real.state = 1;
      });
    },
    pause,
    seekTo: (ms: number) => {
      if (!seeks) return;
      later(() => {
        real.time = ms;
      });
    },
    setRate: () => undefined,
    getTimeMs: () => cache.time,
    getDurationMs: () => cache.duration,
    getState: () => cache.state,
    isPaused: () => cache.state !== 1,
  } as unknown as PlayerAdapter;
  return {
    adapter,
    real,
    cache,
    options,
    pause,
    dispose: () => {
      clearInterval(clock);
      clearInterval(report);
    },
  };
}

const segment = { id: 's', startMs: 10_000, endMs: 15_000, text: 'words' };

/**
 * How the player looks before a pre-roll: `blank` knows no duration yet;
 * `cued` is what the real IFrame does (the video's own duration while cued,
 * the seek target as the current time while unstarted, then buffering).
 */
const PREROLL_VARIANTS = ['blank', 'cued'] as const;
type Variant = (typeof PREROLL_VARIANTS)[number];
const CUED_AD_BUFFER_MS = 1_500;

/**
 * The IFrame player with ads (mobile spec §8.2): while one runs, the clock
 * and the duration are the ad's and a seek is ignored; afterwards the video
 * is where it was left.
 */
function adPlayer({
  duration = 600_000,
  preroll,
  variant = 'blank',
  loadMs,
}: {
  duration?: number;
  /** Starts at the first play. */
  preroll?: { reportedMs: number; lengthMs: number };
  variant?: Variant;
  /** The first play buffers this long before anything moves. */
  loadMs?: number;
} = {}) {
  const video = { time: 0, maxTime: 0 };
  const ad = { time: 0, reportedMs: 0, leftMs: 0 };
  const cued = preroll !== undefined && variant === 'cued';
  let state = cued ? 5 : 2;
  let pending = preroll;
  let loading = loadMs;
  const seeks: number[] = [];
  const read = () => {
    const inAd = ad.leftMs > 0;
    return {
      time: inAd ? ad.time : video.time,
      duration: pending && !cued ? 0 : inAd ? ad.reportedMs : duration,
      state,
    };
  };
  let cache = read();
  const refresh = () => {
    cache = read();
  };
  const later = (apply: () => void) =>
    setTimeout(() => {
      apply();
      refresh();
    }, 120);
  const startAd = (reportedMs: number, lengthMs: number) => {
    Object.assign(ad, { time: 0, reportedMs, leftMs: lengthMs });
    refresh();
  };
  const clock = setInterval(() => {
    if (state !== 1) return;
    if (ad.leftMs > 0) {
      ad.time += 20;
      ad.leftMs -= 20;
      if (ad.leftMs <= 0) refresh();
      return;
    }
    video.time += 20;
    video.maxTime = Math.max(video.maxTime, video.time);
  }, 20);
  const report = setInterval(refresh, 250);
  const driver: PlayerDriver = {
    play: () => {
      later(() => {
        if (loading !== undefined) {
          const waitMs = loading;
          loading = undefined;
          state = 3;
          setTimeout(() => {
            state = 1;
            refresh();
          }, waitMs);
          return;
        }
        if (state === 3) return;
        if (pending && cued) {
          const { reportedMs, lengthMs } = pending;
          state = 3;
          setTimeout(() => {
            pending = undefined;
            state = 1;
            startAd(reportedMs, lengthMs);
          }, CUED_AD_BUFFER_MS);
          return;
        }
        state = 1;
        if (pending) {
          const { reportedMs, lengthMs } = pending;
          pending = undefined;
          startAd(reportedMs, lengthMs);
        }
      });
    },
    pause: () => {
      later(() => {
        state = 2;
      });
    },
    seekTo: (seconds) => {
      seeks.push(seconds * 1000);
      later(() => {
        if (ad.leftMs > 0) return;
        video.time = seconds * 1000;
        if (pending && cued && state === 5) state = -1;
      });
    },
    getCurrentTime: () => cache.time / 1000,
    getDuration: () => cache.duration / 1000,
    getPlayerState: () => cache.state,
    setPlaybackRate: () => undefined,
    subscribeState: () => () => undefined,
    subscribeError: () => () => undefined,
    destroy: () => undefined,
  };
  return {
    adapter: createPlayerAdapter(driver),
    video,
    startAd,
    seeks,
    adLeft: () => ad.leftMs,
    state: () => state,
    setState: (next: number) => {
      state = next;
      refresh();
    },
    dispose: () => {
      clearInterval(clock);
      clearInterval(report);
    },
  };
}

let root: Root | null = null;
let current: DictationPlayer | null = null;

function Probe(props: {
  adapter: PlayerAdapter | null;
  enabled: boolean;
  durationMs: number;
  onProven?: (durationMs: number) => void;
}) {
  current = useDictationPlayer(
    props.adapter,
    props.enabled,
    props.durationMs,
    props.onProven,
  );
  return null;
}

/** `durationMs` is the stored video length; 0 = unknown. */
async function render(
  adapter: PlayerAdapter | null,
  enabled: boolean,
  durationMs = 0,
  onProven?: (durationMs: number) => void,
) {
  if (root === null) {
    root = createRoot(document.createElement('div'));
  }
  await act(async () => {
    root?.render(
      createElement(Probe, { adapter, enabled, durationMs, onProven }),
    );
  });
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function play() {
  await act(async () => {
    current?.playSegment(segment, 1);
  });
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'Date',
      'performance',
      'requestAnimationFrame',
      'cancelAnimationFrame',
    ],
  });
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = null;
  current = null;
  vi.useRealTimers();
});

describe('useDictationPlayer seek landing', () => {
  it('plays an earlier sentence on the first tap despite the stale clock', async () => {
    const player = laggingPlayer(300_000);
    await render(player.adapter, true);

    await play();
    await advance(1_000);
    expect(current?.playing).toBe(true);
    expect(player.real.state).toBe(1);

    // The pass still ends at the sentence end.
    await advance(6_000);
    expect(current?.playing).toBe(false);
    expect(player.real.state).toBe(2);
    expect(player.real.time).toBe(segment.startMs);
    player.dispose();
  });

  it('stops the pass cleanly when the seek never lands', async () => {
    const player = laggingPlayer(300_000, { seeks: false });
    await render(player.adapter, true);

    await play();
    await advance(2_500);
    expect(current?.playing).toBe(true);
    await advance(1_000);
    expect(current?.playing).toBe(false);
    expect(current?.isActive()).toBe(false);
    expect(current?.interrupted).toBe(true);
    expect(player.real.state).toBe(2);
    player.dispose();
  });
});

describe('useDictationPlayer mode changes', () => {
  it('leaves the player alone when it mounts outside a practice mode', async () => {
    const player = laggingPlayer(0, { state: 1 });
    await render(null, false);
    await render(player.adapter, false);
    await advance(500);

    expect(player.pause).not.toHaveBeenCalled();
    player.dispose();
  });

  it('pauses on entering and on leaving a practice mode', async () => {
    const player = laggingPlayer(0, { state: 1 });
    await render(player.adapter, false);

    await render(player.adapter, true);
    expect(player.pause).toHaveBeenCalledTimes(1);
    await render(player.adapter, false);
    expect(player.pause).toHaveBeenCalledTimes(2);
    player.dispose();
  });
});

describe('useDictationPlayer ads and drift', () => {
  /** Run a pass and let the start seek land. */
  async function landedPass() {
    const player = laggingPlayer(0);
    await render(player.adapter, true);
    await play();
    await advance(1_000);
    expect(current?.playing).toBe(true);
    return player;
  }

  it.each([
    ['playing', 2],
    ['cued, then unstarted', 5],
  ])('waits out a pre-roll ad with a frozen clock (%s)', async (_name, state) => {
    const player = laggingPlayer(300_000, { seeks: false, state });
    player.real.frozen = true;
    if (state === 5) {
      // The seek target shows as the current time while unstarted.
      player.real.time = segment.startMs - 150;
    }
    await render(player.adapter, true);
    await play();
    if (state === 5) player.real.state = -1;
    await advance(10_000);
    expect(current?.playing).toBe(true);
    expect(current?.loading).toBe(true);

    // The ad is over: the seek applies and the pass runs to its end.
    player.real.time = segment.startMs - 150;
    player.real.state = 1;
    player.real.frozen = false;
    await advance(7_000);
    expect(current?.playing).toBe(false);
    expect(current?.interrupted).toBe(false);
    expect(player.real.state).toBe(2);
    // This fake drops the seek, so it rests where the pass ended.
    expect(player.real.time).toBeGreaterThan(segment.endMs - 400);
    expect(player.real.time).toBeLessThan(segment.endMs + 600);
    player.dispose();
  });

  it('waits out an ad that shows its own duration', async () => {
    const player = laggingPlayer(300_000, { seeks: false });
    await render(player.adapter, true);
    await play();
    player.real.duration = 15_000;
    player.real.time = 0;
    await advance(8_000);
    expect(current?.playing).toBe(true);

    await act(async () => {
      current?.stop();
    });
    expect(current?.playing).toBe(false);
    await advance(300);
    expect(player.real.state).toBe(2);
    player.dispose();
  });

  it.each([
    ['before the sentence', 2_000],
    ['past the sentence', 40_000],
  ])('stops a landed pass when the clock jumps %s', async (_name, jumpMs) => {
    const player = await landedPass();
    player.real.time = jumpMs;
    await advance(500);
    expect(current?.playing).toBe(false);
    expect(current?.interrupted).toBe(true);
    expect(player.real.state).toBe(2);

    await act(async () => {
      current?.resume(0.75);
    });
    expect(current?.interrupted).toBe(false);
    await advance(1_000);
    expect(current?.playing).toBe(true);
    await advance(7_000);
    expect(current?.playing).toBe(false);
    expect(player.real.time).toBe(segment.startMs);
    player.dispose();
  });

  it('tolerates a clock outside the sentence while buffering', async () => {
    const player = await landedPass();
    player.real.state = 3;
    player.real.time = 2_000;
    await advance(1_000);
    expect(current?.playing).toBe(true);
    expect(current?.interrupted).toBe(false);
    player.dispose();
  });

  it('keeps a paused ad waiting instead of ending the pass', async () => {
    const player = await landedPass();
    player.real.duration = 15_000;
    player.real.time = segment.startMs + 1_000;
    player.real.state = 2;
    await advance(5_000);
    expect(current?.playing).toBe(true);
    expect(current?.interrupted).toBe(false);
    player.dispose();
  });

  it('does not cut a pass that landed a little early', async () => {
    const player = laggingPlayer(0, { seeks: false });
    await render(player.adapter, true);
    await play();
    await advance(200);
    player.real.time = segment.startMs - 600;
    player.real.frozen = true;
    await advance(800);
    expect(current?.playing).toBe(true);
    expect(current?.interrupted).toBe(false);
    player.dispose();
  });

  it('does not call a clock that leaps at the end of a pass a jump', async () => {
    const player = await landedPass();
    const read = player.adapter.getTimeMs;
    let after: number | null = null;
    player.adapter.getTimeMs = () => after ?? read();
    player.pause.mockImplementation(() => {
      after = 100_000;
    });
    await advance(7_000);
    expect(current?.playing).toBe(false);
    expect(current?.interrupted).toBe(false);
    player.dispose();
  });

  it('forgets the interruption when playback is stopped', async () => {
    const player = await landedPass();
    player.real.time = 40_000;
    await advance(500);
    await act(async () => {
      current?.stop();
    });
    expect(current?.interrupted).toBe(false);
    player.dispose();
  });
});

describe('useDictationPlayer passes around an ad', () => {
  /** A finished pass rests at its start and never ran past its end. */
  function expectWholePass(
    player: ReturnType<typeof adPlayer>,
    target = segment,
  ) {
    expect(current?.playing).toBe(false);
    expect(current?.interrupted).toBe(false);
    expect(player.state()).toBe(2);
    expect(player.video.time).toBe(target.startMs);
    expect(player.video.maxTime).toBeLessThan(target.endMs + 600);
  }

  /** A pass cut by a mid-roll, with the notice showing and the ad running. */
  async function cutByMidroll() {
    const player = adPlayer();
    await render(player.adapter, true, 600_000);
    await play();
    await advance(4_000);
    expect(current?.playing).toBe(true);
    // The video is left three seconds into the sentence.
    player.startAd(15_000, 60_000);
    await advance(600);
    expect(current?.interrupted).toBe(true);
    return player;
  }

  async function resumeWithAdLeft(
    player: ReturnType<typeof adPlayer>,
    lengthMs: number,
  ) {
    player.startAd(15_000, lengthMs);
    player.video.maxTime = 0;
    await act(async () => {
      current?.resume(1);
    });
  }

  it('plays the sentence once the ad it was resumed into ends', async () => {
    const player = await cutByMidroll();
    await resumeWithAdLeft(player, 2_000);
    await advance(1_500);
    expect(current?.playing).toBe(true);
    await advance(10_000);
    expectWholePass(player);
    player.dispose();
  });

  it('keeps waiting when the ad outlasts the seek timeout', async () => {
    const player = await cutByMidroll();
    await resumeWithAdLeft(player, 8_000);
    await advance(6_000);
    expect(current?.playing).toBe(true);
    await advance(10_000);
    expectWholePass(player);
    player.dispose();
  });

  it('gives up on an ad after 90 s and says so', async () => {
    const player = await cutByMidroll();
    await resumeWithAdLeft(player, 200_000);
    await advance(85_000);
    expect(current?.playing).toBe(true);
    await advance(7_000);
    expect(current?.playing).toBe(false);
    expect(current?.interrupted).toBe(true);
    expect(player.state()).toBe(2);
    player.dispose();
  });

  it.each(PREROLL_VARIANTS)(
    'waits out a pre-roll before a later sentence (%s)',
    async (variant) => {
      const later = { ...segment, startMs: 20_000, endMs: 25_000 };
      const player = adPlayer({
        preroll: { reportedMs: 15_000, lengthMs: 12_000 },
        variant,
      });
      await render(player.adapter, true, 600_000);
      await act(async () => {
        current?.playSegment(later, 1);
      });
      await advance(10_000);
      expect(current?.playing).toBe(true);
      await advance(15_000);
      expectPlayed(player, later);
      player.dispose();
    },
  );

  // With no duration before the ad and none stored, nothing tells a longer
  // ad from the video: only the end of the sentence is guaranteed there.
  it('never runs past a sentence that ends where the pre-roll does (blank, no stored length)', async () => {
    const player = adPlayer({
      preroll: { reportedMs: 15_000, lengthMs: 12_000 },
    });
    await render(player.adapter, true);
    await play();
    await advance(30_000);
    expect(current?.playing).toBe(false);
    expect(player.state()).toBe(2);
    expect(player.video.maxTime).toBeLessThan(segment.endMs + 600);
    player.dispose();
  });

  it('plays a sentence that ends where the pre-roll does (cued, no stored length)', async () => {
    const player = adPlayer({
      preroll: { reportedMs: 15_000, lengthMs: 12_000 },
      variant: 'cued',
    });
    await render(player.adapter, true);
    await play();
    await advance(30_000);
    expectPlayed(player, segment);
    player.dispose();
  });

  it('learns a shorter video anew with its own player', async () => {
    const long = adPlayer();
    await render(long.adapter, true);
    await play();
    await advance(8_000);

    const short = adPlayer({ duration: 60_000 });
    await render(short.adapter, true);
    await play();
    await advance(10_000);
    expectWholePass(short);
    long.dispose();
    short.dispose();
  });

  it('says so when a player that reports itself unstarted stays stuck', async () => {
    const player = laggingPlayer(0);
    await render(player.adapter, true);
    await play();
    await advance(500);
    player.real.state = -1;
    player.real.time = segment.startMs;
    await advance(4_000);
    expect(current?.playing).toBe(true);
    expect(current?.loading).toBe(true);
    await advance(9_000);
    expect(current?.playing).toBe(false);
    expect(current?.slow).toBe(true);
    expect(current?.interrupted).toBe(false);
    player.dispose();
  });
});

/** The pass played the sentence through: not only never past it. */
function expectPlayed(
  player: ReturnType<typeof adPlayer>,
  target: typeof segment,
) {
  expect(current?.playing).toBe(false);
  expect(current?.interrupted).toBe(false);
  expect(current?.slow).toBe(false);
  expect(player.state()).toBe(2);
  expect(player.video.time).toBe(target.startMs);
  expect(player.video.maxTime).toBeGreaterThan(target.endMs - 400);
  expect(player.video.maxTime).toBeLessThan(target.endMs + 600);
}

describe('useDictationPlayer with the stored video duration', () => {
  it('is not poisoned by an ad longer than the video', async () => {
    const player = adPlayer({ duration: 60_000 });
    await render(player.adapter, true, 60_000);
    // The ad is up before the first press, and outlasts four of them.
    player.startAd(110_000, 30_000);
    for (let press = 0; press < 4; press += 1) {
      await play();
      await advance(5_000);
      expect(player.video.maxTime).toBeLessThan(segment.endMs + 600);
      await act(async () => {
        current?.stop();
      });
    }
    await play();
    await advance(25_000);
    expectPlayed(player, segment);
    player.dispose();
  });

  it.each(
    PREROLL_VARIANTS.flatMap((variant) =>
      [
        [0, 5_000],
        [2_000, 7_000],
        [10_000, 15_000],
      ].map(([startMs, endMs]) => [startMs!, endMs!, variant] as const),
    ),
  )(
    'plays the sentence %i-%i after a pre-roll, not the pre-roll (%s)',
    async (startMs, endMs, variant) => {
      const target = { ...segment, startMs, endMs };
      const player = adPlayer({
        preroll: { reportedMs: 15_000, lengthMs: 12_000 },
        variant,
      });
      await render(player.adapter, true, 600_000);
      await act(async () => {
        current?.playSegment(target, 1);
      });
      await advance(10_000);
      expect(current?.playing).toBe(true);
      expect(current?.loading).toBe(false);
      await advance(15_000);
      expectPlayed(player, target);
      player.dispose();
    },
  );

  it('cuts a mid-roll at once, even when its clock sits in the sentence', async () => {
    const target = { ...segment, startMs: 0, endMs: 5_000 };
    const player = adPlayer();
    await render(player.adapter, true, 600_000);
    await act(async () => {
      current?.playSegment(target, 1);
    });
    await advance(2_000);
    player.startAd(15_000, 30_000);
    await advance(600);
    expect(current?.playing).toBe(false);
    expect(current?.interrupted).toBe(true);
    player.dispose();
  });

  it('sends the start seek again only once', async () => {
    const player = adPlayer();
    await render(player.adapter, true, 600_000);
    player.startAd(15_000, 5_000);
    await play();
    await advance(20_000);
    expect(player.seeks.filter((ms) => ms < segment.startMs)).toHaveLength(2);
    player.dispose();
  });

  it('learns the duration anew after giving up on an ad', async () => {
    const player = adPlayer({ duration: 60_000 });
    await render(player.adapter, true);
    await play();
    await advance(8_000);
    // What looks like an ad for longer than any ad lasts.
    player.startAd(20_000, 95_000);
    await act(async () => {
      current?.resume(1);
    });
    await advance(92_000);
    expect(current?.interrupted).toBe(true);
    // The ad is gone.
    player.startAd(20_000, 0);
    player.video.maxTime = 0;
    await play();
    await advance(10_000);
    expectPlayed(player, segment);
    player.dispose();
  });

  it('forgets a duration learned from an ad once it gives up on it', async () => {
    const player = adPlayer({ duration: 60_000 });
    await render(player.adapter, true);
    // Nothing stored: the longer ad passes for the video, then the video
    // itself looks like the ad.
    player.startAd(110_000, 1_000);
    await play();
    await advance(95_000);
    expect(current?.interrupted).toBe(true);
    player.video.maxTime = 0;
    await play();
    await advance(10_000);
    expectPlayed(player, segment);
    player.dispose();
  });
});

describe('useDictationPlayer learned duration', () => {
  it('is forgotten on Dừng, so an ad learned as the video does not stick', async () => {
    const player = adPlayer({ duration: 60_000 });
    await render(player.adapter, true);
    // Nothing stored: the longer ad passes for the video.
    player.startAd(110_000, 1_000);
    await play();
    await advance(500);
    await act(async () => {
      current?.stop();
    });
    player.startAd(110_000, 0);
    player.video.maxTime = 0;
    await play();
    await advance(10_000);
    expectPlayed(player, segment);
    player.dispose();
  });
});

describe('useDictationPlayer on a slow load', () => {
  it('shows loading, not an ad, while the player buffers', async () => {
    const player = adPlayer({ loadMs: 8_000 });
    await render(player.adapter, true, 600_000);
    await play();
    await advance(300);
    // Too early to say anything.
    expect(current?.loading).toBe(false);
    await advance(5_000);
    expect(current?.playing).toBe(true);
    expect(current?.loading).toBe(true);
    expect(current?.interrupted).toBe(false);
    await advance(5_000);
    expect(current?.loading).toBe(false);
    await advance(6_000);
    expectPlayed(player, segment);
    player.dispose();
  });

  it('gives up after 12 s without progress and offers another try', async () => {
    const player = adPlayer({ loadMs: 60_000 });
    await render(player.adapter, true, 600_000);
    await play();
    await advance(11_000);
    expect(current?.playing).toBe(true);
    await advance(2_000);
    expect(current?.playing).toBe(false);
    expect(current?.loading).toBe(false);
    expect(current?.slow).toBe(true);
    expect(current?.interrupted).toBe(false);
    await act(async () => {
      current?.stop();
    });
    expect(current?.slow).toBe(false);
    player.dispose();
  });

  it('does not land while the player reports no duration', async () => {
    const player = laggingPlayer(0, { seeks: false });
    player.real.duration = 0;
    player.real.time = segment.startMs;
    player.real.frozen = true;
    await render(player.adapter, true, 600_000);
    await play();
    await advance(3_000);
    expect(current?.loading).toBe(true);
    player.real.duration = 600_000;
    player.real.frozen = false;
    await advance(7_000);
    expect(current?.playing).toBe(false);
    expect(current?.interrupted).toBe(false);
    expect(current?.slow).toBe(false);
    player.dispose();
  });
});

describe('useDictationPlayer with a stored length that is wrong (§8.2)', () => {
  const STORED = 600_000;

  async function renderProving(adapter: PlayerAdapter, proven = vi.fn()) {
    await render(adapter, true, STORED, proven);
    return proven;
  }

  async function giveUp() {
    await play();
    await advance(92_000);
    expect(current?.interrupted).toBe(true);
  }

  it('ignores it after one capped wait, and takes the proven length', async () => {
    // The video was trimmed after it was saved.
    const player = adPlayer({ duration: 500_000 });
    const proven = await renderProving(player.adapter);
    await giveUp();
    expect(proven).not.toHaveBeenCalled();

    player.video.maxTime = 0;
    await play();
    await advance(10_000);
    expectPlayed(player, segment);
    expect(proven).toHaveBeenCalledExactlyOnceWith(500_000);

    // The proven length now tells an ad from the video, a longer one too.
    player.startAd(700_000, 5_000);
    player.video.maxTime = 0;
    await play();
    await advance(15_000);
    expectPlayed(player, segment);
    expect(proven).toHaveBeenCalledTimes(1);
    player.dispose();
  });

  it('keeps it when it was right after all', async () => {
    const player = adPlayer({ duration: STORED });
    const proven = await renderProving(player.adapter);
    player.startAd(15_000, 100_000);
    await giveUp();
    // The learner skipped the long ad.
    player.startAd(15_000, 0);

    player.video.maxTime = 0;
    await play();
    await advance(10_000);
    expectPlayed(player, segment);
    expect(proven).not.toHaveBeenCalled();
    player.dispose();
  });

  async function playTarget(target: typeof segment) {
    await act(async () => {
      current?.playSegment(target, 1);
    });
  }

  it('saves nothing after an ad that sat paused past the cap', async () => {
    const player = adPlayer({
      duration: STORED,
      preroll: { reportedMs: 30_000, lengthMs: 30_000 },
      variant: 'cued',
    });
    const proven = await renderProving(player.adapter);
    const target = { ...segment, startMs: 2_500, endMs: 7_000 };

    await playTarget(target);
    await advance(2_240);
    player.setState(2);
    await advance(92_000);
    // The pass still ends: only the stored length keeps being believed.
    expect(current?.interrupted).toBe(true);

    await playTarget(target);
    await advance(45_000);
    expectPlayed(player, target);
    expect(proven).not.toHaveBeenCalled();
    player.dispose();
  });

  it('replaces a length it saved wrong with the true one', async () => {
    const player = adPlayer({ duration: STORED });
    const proven = await renderProving(player.adapter);
    const target = { ...segment, startMs: 93_000, endMs: 98_000 };
    // An ad long enough for its clock to run through the sentence start.
    player.startAd(180_000, 180_000);
    await playTarget(target);
    await advance(92_000);
    await playTarget(target);
    await advance(9_000);
    expect(proven.mock.calls).toEqual([[180_000]]);

    player.startAd(180_000, 0);
    await playTarget(target);
    await advance(95_000);
    await playTarget(target);
    await advance(9_000);
    expect(proven.mock.calls).toEqual([[180_000], [STORED]]);
    player.dispose();
  });

  it('believes it again once the video shows it', async () => {
    const player = adPlayer({ duration: STORED });
    const proven = await renderProving(player.adapter);
    player.startAd(15_000, 200_000);
    await giveUp();
    await play();
    await advance(5_000);
    player.startAd(15_000, 0);

    player.video.maxTime = 0;
    await play();
    await advance(10_000);
    expectPlayed(player, segment);

    // A longer ad is an ad again, not a longer video.
    player.startAd(700_000, 20_000);
    player.video.maxTime = 0;
    await play();
    await advance(30_000);
    expectPlayed(player, segment);
    expect(proven).not.toHaveBeenCalled();
    player.dispose();
  });

  it('learns from the press on a player whose length is doubted', async () => {
    const player = laggingPlayer(10_000, { seeks: false });
    player.real.duration = 500_000;
    player.cache.duration = 500_000;
    doubtDuration(player.adapter);
    const proven = await renderProving(player.adapter);
    await play();
    // A shorter ad before the first look at the player.
    player.real.duration = 400_000;
    player.cache.duration = 400_000;
    await advance(500);
    expect(proven).not.toHaveBeenCalled();
    player.dispose();
  });

  it('takes no proof from a length too short for the sentence', async () => {
    const player = adPlayer({ duration: STORED });
    const proven = await renderProving(player.adapter);
    player.startAd(12_000, 200_000);
    await giveUp();
    await play();
    await advance(5_000);
    expect(proven).not.toHaveBeenCalled();
    player.dispose();
  });
});

describe('useDictationPlayer around a known ad (§8.2)', () => {
  it('does not call an unstarted player slow once an ad has shown', async () => {
    const player = laggingPlayer(0, { seeks: false });
    await render(player.adapter, true, 600_000);
    await play();
    player.real.duration = 15_000;
    await advance(3_000);
    // The ad is over, but the video is not up yet.
    player.real.duration = 600_000;
    player.real.state = -1;
    await advance(500);
    // The one repeated seek and play changes nothing yet.
    player.real.state = -1;
    await advance(20_000);
    expect(current?.playing).toBe(true);
    expect(current?.loading).toBe(true);
    expect(current?.slow).toBe(false);
    expect(current?.interrupted).toBe(false);
    // It still does not wait for ever.
    await advance(75_000);
    expect(current?.playing).toBe(false);
    expect(current?.interrupted).toBe(true);
    player.dispose();
  });

  it('forgets the ad once a sentence is reached', async () => {
    const player = laggingPlayer(0);
    await render(player.adapter, true, 600_000);
    await play();
    player.real.duration = 15_000;
    await advance(1_000);
    player.real.duration = 600_000;
    await advance(10_000);
    expect(current?.playing).toBe(false);
    expect(current?.interrupted).toBe(false);

    // Unstarted now is a slow load like any other.
    player.options.deaf = true;
    player.real.state = -1;
    await play();
    await advance(13_000);
    expect(current?.slow).toBe(true);
    player.dispose();
  });
});
