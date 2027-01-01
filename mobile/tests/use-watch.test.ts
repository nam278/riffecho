// @vitest-environment happy-dom
/**
 * Xem autoplay invariants (owner 2026-12-13): entering Xem plays once
 * per mounted adapter; practice modes never play; mode round-trips do
 * not replay a paused video; a remounted adapter (retry) plays again.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

const lifecycleMocks = vi.hoisted(() => ({
  listeners: new Set<(isActive: boolean) => void>(),
  setActive(isActive: boolean) {
    for (const listener of [...this.listeners]) listener(isActive);
  },
}));

const saves = vi.hoisted(() => ({ segment: vi.fn(async () => undefined) }));
vi.mock('@/state/library', () => ({ saveActiveSegment: saves.segment }));
vi.mock('@/platform/app-lifecycle', () => ({
  platformName: () => 'web',
  onAppStateChange: (onChange: (isActive: boolean) => void) => {
    lifecycleMocks.listeners.add(onChange);
    return () => {
      lifecycleMocks.listeners.delete(onChange);
    };
  },
}));

import type { PlayerAdapter } from '@/platform/player';
import { doubtDuration } from '@/state/stored-duration';
import { useWatchPlayer, type WatchState } from '@/state/use-watch';
import type { PlayerState } from '@/state/use-player';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

type FakeAdapter = PlayerAdapter & {
  play: ReturnType<typeof vi.fn>;
  emitState: (state: number) => void;
};

function fakeAdapter(getTimeMs: () => number = () => 0): FakeAdapter {
  const listeners = new Set<(state: number) => void>();
  return {
    play: vi.fn(async () => undefined),
    pause: vi.fn(),
    seekTo: vi.fn(),
    setRate: vi.fn(),
    getTimeMs,
    getDurationMs: () => 0,
    getState: () => 2,
    isPaused: () => true,
    onStateChange: (cb: (state: number) => void) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    destroy: vi.fn(),
    emitState: (state: number) => {
      act(() => {
        for (const cb of [...listeners]) cb(state);
      });
    },
  } as never;
}

function readyPlayer(adapter: PlayerAdapter, segments: unknown[] = []): PlayerState {
  return {
    status: 'ready',
    adapter,
    video: { transcript: { segments } },
  } as never;
}

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let latest: WatchState | null = null;
let renderCount = 0;

function Probe(props: { player: PlayerState; enabled: boolean }) {
  latest = useWatchPlayer({} as never, 'video-1', props.player, props.enabled);
  renderCount += 1;
  return null;
}

function render(player: PlayerState, enabled: boolean): void {
  act(() => {
    root?.render(createElement(Probe, { player, enabled }));
  });
}

function mount(): void {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  latest = null;
  renderCount = 0;
}

afterEach(() => {
  if (root !== null) {
    act(() => root?.unmount());
  }
  container?.remove();
  root = null;
  container = null;
  lifecycleMocks.listeners.clear();
});

describe('useWatchPlayer segments', () => {
  it('hands out the same array while loading and ready', () => {
    const video = { transcript: { segments: [] as unknown[] } };
    mount();
    render({ status: 'loading', opened: { video } } as never, true);
    const loading = latest?.segments;
    render({ status: 'ready', adapter: fakeAdapter(), video } as never, true);

    expect(loading).toBe(video.transcript.segments);
    expect(latest?.segments).toBe(loading);
  });
});

describe('useWatchPlayer autoplay', () => {
  it('forgets a halt from a practice mode on the way back into Xem', () => {
    const adapter = fakeAdapter();
    mount();
    render({ status: 'loading' } as never, false);
    act(() => latest?.halt());

    render(readyPlayer(adapter), true);

    expect(adapter.play).toHaveBeenCalledTimes(1);
  });

  it('plays once when Xem is entered with a ready adapter', () => {
    const adapter = fakeAdapter();
    mount();
    render(readyPlayer(adapter), true);
    expect(adapter.play).toHaveBeenCalledTimes(1);

    // A play issued before cueing is ignored by the player, so the
    // buffering/cued states retry; PLAYING stops the pursuit for good.
    adapter.emitState(5);
    expect(adapter.play).toHaveBeenCalledTimes(2);
    adapter.emitState(1);
    adapter.emitState(3);
    expect(adapter.play).toHaveBeenCalledTimes(2);

    // Mode round-trip with the same adapter must not replay.
    render(readyPlayer(adapter), false);
    render(readyPlayer(adapter), true);
    expect(adapter.play).toHaveBeenCalledTimes(2);
  });

  it('does not retry a refused autoplay after a mode round-trip', () => {
    const adapter = fakeAdapter();
    mount();
    render(readyPlayer(adapter), true);
    expect(adapter.play).toHaveBeenCalledTimes(1);

    // Refused autoplay: PLAYING never arrives, but buffering still
    // retries within this first Xem entry.
    adapter.emitState(3);
    expect(adapter.play).toHaveBeenCalledTimes(2);

    // The adapter was marked attempted up front, so leaving and
    // returning to Xem does not re-attempt.
    render(readyPlayer(adapter), false);
    render(readyPlayer(adapter), true);
    expect(adapter.play).toHaveBeenCalledTimes(2);
  });

  it('never plays while disabled, then plays on entering Xem', () => {
    const adapter = fakeAdapter();
    mount();
    render(readyPlayer(adapter), false);
    expect(adapter.play).not.toHaveBeenCalled();

    render(readyPlayer(adapter), true);
    expect(adapter.play).toHaveBeenCalledTimes(1);
  });

  it('re-renders on sentence changes, not on every clock tick', () => {
    let clock = 0;
    const adapter = fakeAdapter(() => clock);
    const segments = [
      { id: 'a', startMs: 0, endMs: 1_000, text: 'one' },
      { id: 'b', startMs: 1_000, endMs: 2_000, text: 'two' },
    ];
    mount();
    render(readyPlayer(adapter, segments), true);
    // The mount poll already resolves sentence 1 at t=0.
    expect(latest?.activeIndex).toBe(0);

    // Playing: each state change polls the clock; the transition to
    // playing renders once.
    adapter.isPaused = () => false;
    clock = 100;
    adapter.emitState(1);
    expect(latest?.activeIndex).toBe(0);
    const afterFirstTick = renderCount;

    // Further ticks inside the same sentence (the 10/s clock poll)
    // must not re-render the transcript.
    clock = 500;
    adapter.emitState(1);
    clock = 900;
    adapter.emitState(1);
    expect(latest?.activeIndex).toBe(0);
    expect(renderCount).toBe(afterFirstTick);

    // Crossing into the next sentence renders once.
    clock = 1_200;
    adapter.emitState(1);
    expect(latest?.activeIndex).toBe(1);
    expect(renderCount).toBe(afterFirstTick + 1);
  });

  it('skips clock polling while the app is backgrounded', () => {
    let clock = 0;
    const adapter = fakeAdapter(() => clock);
    const segments = [
      { id: 'a', startMs: 0, endMs: 1_000, text: 'one' },
      { id: 'b', startMs: 1_000, endMs: 2_000, text: 'two' },
    ];
    mount();
    render(readyPlayer(adapter, segments), true);
    adapter.isPaused = () => false;
    clock = 100;
    adapter.emitState(1);
    expect(latest?.activeIndex).toBe(0);

    // Native background audio keeps the Android WebView page visible, so
    // document.hidden is false; Capacitor's appStateChange still gates the
    // clock while the Activity is stopped.
    act(() => lifecycleMocks.setActive(false));
    clock = 1_500;
    adapter.emitState(1);
    expect(latest?.activeIndex).toBe(0);

    act(() => lifecycleMocks.setActive(true));
    adapter.emitState(1);
    expect(latest?.activeIndex).toBe(1);
  });

  it('plays again for a remounted adapter (retry)', () => {
    const first = fakeAdapter();
    const second = fakeAdapter();
    mount();
    render(readyPlayer(first), true);
    expect(first.play).toHaveBeenCalledTimes(1);

    render(readyPlayer(second), true);
    expect(second.play).toHaveBeenCalledTimes(1);
    expect(first.play).toHaveBeenCalledTimes(1);
  });
});

/** A player whose clock, duration and state the test sets. */
function steeredAdapter() {
  const media = { time: 0, duration: 428_000, state: 1 };
  const listeners = new Set<(state: number) => void>();
  const adapter = {
    play: vi.fn(async () => undefined),
    pause: vi.fn(() => {
      media.state = 2;
    }),
    seekTo: vi.fn(),
    setRate: vi.fn(),
    getTimeMs: () => media.time,
    getDurationMs: () => media.duration,
    getState: () => media.state,
    isPaused: () => media.state !== 1,
    onStateChange: (cb: (state: number) => void) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    destroy: vi.fn(),
  } as unknown as PlayerAdapter;
  const emit = (state: number) => {
    act(() => {
      for (const cb of [...listeners]) cb(state);
    });
  };
  const player = {
    status: 'ready',
    adapter,
    video: { durationMs: 428_000, transcript: { segments: [] } },
  } as never;
  return { media, adapter, emit, player };
}

function tick(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe('useWatchPlayer ad notice', () => {
  afterEach(() => vi.useRealTimers());

  it('stays quiet when the clock only jumps', () => {
    vi.useFakeTimers();
    const { media, player } = steeredAdapter();
    mount();
    render(player, true);
    media.time = 8_000;
    tick(100);
    expect(latest?.adSuspected).toBe(false);
  });

  it('shows while another duration plays and leaves with it', () => {
    vi.useFakeTimers();
    const { media, emit, player } = steeredAdapter();
    mount();
    render(player, true);
    media.duration = 15_000;
    tick(100);
    expect(latest?.adSuspected).toBe(true);

    // The state event arrives while the cached state is still buffering.
    media.state = 3;
    emit(1);
    media.state = 1;
    media.duration = 428_000;
    media.time = 8_000;
    tick(200);
    expect(latest?.adSuspected).toBe(false);
  });
});

describe('useWatchPlayer highlight and the ad notice (§8.2)', () => {
  afterEach(() => vi.useRealTimers());

  const two = [
    { id: 'seg_0', startMs: 0, endMs: 5_000, text: 'one' },
    { id: 'seg_60000', startMs: 60_000, endMs: 65_000, text: 'two' },
  ];

  it('lights no sentence off the clock of an ad', () => {
    vi.useFakeTimers();
    const { media, player } = steeredAdapter();
    (player as { video: { transcript: { segments: unknown[] } } }).video.transcript.segments =
      two;
    media.duration = 15_000;
    media.time = 1_000;
    mount();
    render(player, true);
    tick(500);
    expect(latest?.activeIndex).toBe(-1);
    expect(latest?.videoSeen).toBe(false);

    media.duration = 428_000;
    media.time = 61_000;
    tick(100);
    expect(latest?.activeIndex).toBe(1);
    expect(latest?.videoSeen).toBe(true);
    render(player, false);
    expect(latest?.videoSeen).toBe(false);
  });

  it('keeps the sentence just spoken through a gap and a jumped clock', () => {
    vi.useFakeTimers();
    const { media, emit, player } = steeredAdapter();
    (player as { video: unknown }).video = { transcript: { segments: two } };
    media.state = 2;
    media.time = 6_000;
    mount();
    render(player, true);
    // A pause between sentences keeps the last sentence lit (active hold).
    expect([latest?.activeIndex, latest?.spokenIndex]).toEqual([0, 0]);

    // A jump that may be an ad says nothing about the video yet.
    media.time = 61_000;
    emit(2);
    expect(latest?.spokenIndex).toBe(0);
    tick(500);
    expect(latest?.spokenIndex).toBe(1);
    render(player, false);
    expect(latest?.spokenIndex).toBe(-1);
  });

  it('lights the sentence again after a paused jump of unknown length', () => {
    vi.useFakeTimers();
    const { media, emit, player } = steeredAdapter();
    (player as { video: unknown }).video = { transcript: { segments: two } };
    media.state = 2;
    media.time = 1_000;
    mount();
    render(player, true);
    expect(latest?.activeIndex).toBe(0);
    media.time = 61_000;
    emit(2);
    expect(latest?.activeIndex).toBe(-1);
    tick(500);
    expect(latest?.adSuspected).toBe(false);
    expect(latest?.activeIndex).toBe(1);
  });
});

describe('useWatchPlayer stored length that is wrong (§8.2)', () => {
  afterEach(() => vi.useRealTimers());

  it('gives up on it after one capped wait, on that player only', () => {
    vi.useFakeTimers();
    const { media, player } = steeredAdapter();
    mount();
    render(player, true);
    media.duration = 300_000;
    tick(80_000);
    expect(latest?.adSuspected).toBe(true);
    tick(11_000);
    expect(latest?.adSuspected).toBe(false);
    media.time = 100;
    tick(5_000);
    expect(latest?.adSuspected).toBe(false);

    const other = steeredAdapter();
    other.media.duration = 300_000;
    render(other.player, true);
    tick(100);
    expect(latest?.adSuspected).toBe(true);
  });

  it('counts only the time the ad was playing', () => {
    vi.useFakeTimers();
    const { media, emit, player } = steeredAdapter();
    mount();
    render(player, true);
    media.duration = 300_000;
    tick(100);
    media.state = 2;
    emit(2);
    tick(100_000);
    expect(latest?.adSuspected).toBe(true);
  });

  it('counts a gap between two looks as a moment, not as the whole', () => {
    vi.useFakeTimers();
    const { media, player } = steeredAdapter();
    mount();
    render(player, true);
    media.duration = 300_000;
    tick(1_000);
    // The app was away, the ad still up when it came back.
    act(() => lifecycleMocks.setActive(false));
    tick(100_000);
    act(() => lifecycleMocks.setActive(true));
    tick(200);
    expect(latest?.adSuspected).toBe(true);
  });

  it('follows the practice side having given up on it', () => {
    vi.useFakeTimers();
    const { adapter, media, player } = steeredAdapter();
    doubtDuration(adapter);
    media.duration = 300_000;
    mount();
    render(player, true);
    tick(100);
    expect(latest?.adSuspected).toBe(false);
  });
});

describe('useWatchPlayer slow notice and ads (§8.2)', () => {
  afterEach(() => vi.useRealTimers());

  function tapped() {
    vi.useFakeTimers();
    const steered = steeredAdapter();
    steered.media.state = 3;
    mount();
    render(steered.player, true);
    act(() => latest?.play());
    return steered;
  }

  it('is not held back by a length that is no longer believed', () => {
    vi.useFakeTimers();
    const { adapter, media, player } = steeredAdapter();
    doubtDuration(adapter);
    media.duration = 15_000;
    media.state = 3;
    mount();
    render(player, true);
    act(() => latest?.play());
    tick(13_000);
    expect(latest?.slow).toBe(true);
  });

  it('forgets the ad once the video has played again', () => {
    vi.useFakeTimers();
    const { media, emit, player } = steeredAdapter();
    mount();
    render(player, true);
    media.duration = 15_000;
    tick(500);
    media.duration = 428_000;
    tick(500);
    media.state = 2;
    emit(2);
    media.state = -1;
    act(() => latest?.play());
    tick(13_000);
    expect(latest?.slow).toBe(true);
  });

  it('stays quiet while the ad signs are on', () => {
    const { media } = tapped();
    media.duration = 15_000;
    tick(20_000);
    expect(latest?.slow).toBe(false);
    expect(latest?.starting).toBe(true);
  });

  it('stays quiet while unstarted after a known ad, but not for ever', () => {
    const { media } = tapped();
    media.duration = 15_000;
    tick(13_000);
    media.duration = 428_000;
    media.state = -1;
    tick(24_000);
    expect(latest?.slow).toBe(false);
    expect(latest?.starting).toBe(true);
    tick(90_000);
    expect(latest?.slow).toBe(true);
    expect(latest?.starting).toBe(false);
  });
});

describe('useWatchPlayer ad notice after a break', () => {
  afterEach(() => vi.useRealTimers());

  it('keeps polling a paused ad after the app was away', () => {
    vi.useFakeTimers();
    const { media, emit, player } = steeredAdapter();
    mount();
    render(player, true);
    media.duration = 15_000;
    tick(100);
    media.state = 2;
    emit(2);
    // Away: the one-off re-poll finds the app hidden and ends its chain.
    act(() => lifecycleMocks.setActive(false));
    tick(1_000);
    act(() => lifecycleMocks.setActive(true));
    media.duration = 428_000;
    tick(500);
    expect(latest?.adSuspected).toBe(false);
  });
});

describe('useWatchPlayer play feedback', () => {
  afterEach(() => vi.useRealTimers());

  function stuck() {
    vi.useFakeTimers();
    const steered = steeredAdapter();
    steered.media.state = 3;
    mount();
    render(steered.player, true);
    act(() => latest?.play());
    return steered;
  }

  it('shows a tap is being worked on until the video plays', () => {
    const { adapter, media, emit } = stuck();
    expect(adapter.play).toHaveBeenCalled();
    expect(latest?.starting).toBe(true);

    media.state = 1;
    emit(1);
    expect(latest?.starting).toBe(false);
    expect(latest?.slow).toBe(false);
  });

  it('offers another try after 12 s without playing', () => {
    const { media, emit } = stuck();
    tick(11_000);
    expect(latest?.starting).toBe(true);
    expect(latest?.slow).toBe(false);
    tick(1_500);
    expect(latest?.starting).toBe(false);
    expect(latest?.slow).toBe(true);

    // It arrives after all.
    media.state = 1;
    emit(1);
    expect(latest?.slow).toBe(false);
  });

  it('forgets a slow load when Xem is left', () => {
    const { player } = stuck();
    tick(13_000);
    expect(latest?.slow).toBe(true);
    render(player, false);
    render(player, true);
    expect(latest?.slow).toBe(false);
  });

  it('stops waiting when the learner taps again', () => {
    const { adapter } = stuck();
    act(() => latest?.cancelPlay());
    expect(adapter.pause).toHaveBeenCalled();
    expect(latest?.starting).toBe(false);
    tick(13_000);
    expect(latest?.slow).toBe(false);
  });
});

describe('useWatchPlayer on the way back to the app', () => {
  it('leaves a video halted in a practice mode', () => {
    const { media, adapter, emit, player } = steeredAdapter();
    media.state = -1;
    mount();
    render(player, false);
    act(() => latest?.halt());

    act(() => lifecycleMocks.setActive(true));
    media.state = 1;
    emit(1);

    expect(media.state).toBe(2);
    expect(adapter.pause).toHaveBeenCalled();
  });

  it('gives Xem back to the learner', () => {
    const { media, emit, player } = steeredAdapter();
    media.state = -1;
    mount();
    render(player, true);
    act(() => latest?.halt());

    act(() => lifecycleMocks.setActive(true));
    media.state = 1;
    emit(1);

    expect(media.state).toBe(1);
  });

  it('saves a tap on the sentence lit when the app left', () => {
    const { media, emit, player } = steeredAdapter();
    const segments = [
      { id: 'a', startMs: 0, endMs: 1_000, text: 'one' },
      { id: 'b', startMs: 1_000, endMs: 2_000, text: 'two' },
    ];
    const withSegments = {
      ...(player as unknown as object),
      video: { durationMs: 428_000, transcript: { segments } },
    } as never;
    mount();
    render(withSegments, true);
    media.time = 100;
    emit(1);
    expect(latest?.activeIndex).toBe(0);
    saves.segment.mockClear();
    // Away and back with the video paused: nothing moves the light, while
    // the storage may have gone on without it.
    act(() => lifecycleMocks.setActive(false));
    act(() => lifecycleMocks.setActive(true));

    act(() => latest?.seekToSegment(0));

    expect(saves.segment).toHaveBeenCalledWith({}, 'video-1', 'a');
  });
});
