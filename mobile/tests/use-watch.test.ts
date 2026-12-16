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

vi.mock('@/platform/app-lifecycle', () => ({
  onAppStateChange: (onChange: (isActive: boolean) => void) => {
    lifecycleMocks.listeners.add(onChange);
    return () => {
      lifecycleMocks.listeners.delete(onChange);
    };
  },
}));

import type { PlayerAdapter } from '@/platform/player';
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

describe('useWatchPlayer autoplay', () => {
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
