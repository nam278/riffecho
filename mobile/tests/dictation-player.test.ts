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

import type { PlayerAdapter } from '@/platform/player';
import {
  useDictationPlayer,
  type DictationPlayer,
} from '@/state/use-dictation-player';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

/** Real player state plus the cached copy the IFrame API reads from. */
function laggingPlayer(startMs: number, { seeks = true, state = 2 } = {}) {
  const real = { time: startMs, state };
  const cache = { ...real };
  const later = (apply: () => void) =>
    setTimeout(() => {
      apply();
      Object.assign(cache, real);
    }, 120);
  const clock = setInterval(() => {
    if (real.state === 1) real.time += 20;
  }, 20);
  const report = setInterval(() => Object.assign(cache, real), 250);
  const pause = vi.fn(() => {
    later(() => {
      real.state = 2;
    });
  });
  const adapter = {
    play: async () => {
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
    getState: () => cache.state,
    isPaused: () => cache.state !== 1,
  } as unknown as PlayerAdapter;
  return {
    adapter,
    real,
    pause,
    dispose: () => {
      clearInterval(clock);
      clearInterval(report);
    },
  };
}

const segment = { id: 's', startMs: 10_000, endMs: 15_000, text: 'words' };

let root: Root | null = null;
let current: DictationPlayer | null = null;

function Probe(props: { adapter: PlayerAdapter | null; enabled: boolean }) {
  current = useDictationPlayer(props.adapter, props.enabled);
  return null;
}

async function render(adapter: PlayerAdapter | null, enabled: boolean) {
  if (root === null) {
    root = createRoot(document.createElement('div'));
  }
  await act(async () => {
    root?.render(createElement(Probe, { adapter, enabled }));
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
