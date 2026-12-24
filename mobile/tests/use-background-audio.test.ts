// @vitest-environment happy-dom
/**
 * Opt-in Xem background audio hook (mobile spec §8.8): native session/
 * service starts only for watching + enabled + PLAYING/BUFFERING, stops
 * on pause/end/mode/disable/unmount, stays alive across buffering without
 * churn, pauses on the Android notification "Dừng" event, and resyncs on
 * foreground without auto-playing.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const appListeners = new Set<(state: { isActive: boolean }) => void>();
  const stopListener: { current: (() => void) | null } = { current: null };
  return {
    appListeners,
    stopListener,
    start: vi.fn(async (_title: string) => undefined),
    stop: vi.fn(async () => undefined),
    addStopListener: vi.fn(async (listener: () => void) => {
      stopListener.current = listener;
      return { remove: async () => undefined };
    }),
    addAppListener: vi.fn(
      async (
        _event: string,
        cb: (state: { isActive: boolean }) => void,
      ) => {
        appListeners.add(cb);
        return {
          remove: async () => {
            appListeners.delete(cb);
          },
        };
      },
    ),
  };
});

vi.mock('@capacitor/app', () => ({
  App: { addListener: mocks.addAppListener },
}));

vi.mock('@/platform/background-audio', () => ({
  startBackgroundAudio: mocks.start,
  stopBackgroundAudio: mocks.stop,
  addBackgroundAudioStopListener: mocks.addStopListener,
  setBackgroundAudioHold: async () => undefined,
}));

import type { PlayerAdapter } from '@/platform/player';
import { useBackgroundAudio } from '@/state/use-background-audio';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function fakeAdapter(initial = 1) {
  let state = initial;
  const listeners = new Set<(state: number) => void>();
  const adapter: PlayerAdapter = {
    play: vi.fn(async () => undefined),
    pause: vi.fn(() => {
      state = 2;
    }),
    seekTo: vi.fn(),
    setRate: vi.fn(),
    getTimeMs: () => 0,
    getDurationMs: () => 0,
    getState: () => state,
    isPaused: () => state !== 1,
    onStateChange: (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    onError: () => () => undefined,
    destroy: vi.fn(),
  };
  const emit = (next: number) => {
    state = next;
    act(() => {
      for (const cb of [...listeners]) cb(next);
    });
  };
  const setStateSilently = (next: number) => {
    state = next;
  };
  return { adapter, emit, setStateSilently };
}

function Probe(props: {
  adapter: PlayerAdapter | null;
  title?: string;
  watching: boolean;
  enabled: boolean;
  onHandle?: (isResumingAfterHiddenPause: () => boolean) => void;
}) {
  const { isResumingAfterHiddenPause } = useBackgroundAudio({
    adapter: props.adapter,
    title: props.title ?? 'Video title',
    watching: props.watching,
    enabled: props.enabled,
  });
  props.onHandle?.(isResumingAfterHiddenPause);
  return null;
}

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let documentHidden = false;

function mount(): void {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
}

function render(props: {
  adapter: PlayerAdapter | null;
  title?: string;
  watching: boolean;
  enabled: boolean;
  onHandle?: (isResumingAfterHiddenPause: () => boolean) => void;
}): void {
  act(() => {
    root?.render(createElement(Probe, props));
  });
}

function setDocumentHidden(next: boolean): void {
  documentHidden = next;
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

beforeEach(() => {
  mocks.start.mockClear().mockResolvedValue(undefined);
  mocks.stop.mockClear().mockResolvedValue(undefined);
  mocks.addStopListener.mockClear();
  mocks.addAppListener.mockClear();
  mocks.appListeners.clear();
  mocks.stopListener.current = null;
  documentHidden = false;
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => documentHidden,
  });
});

afterEach(() => {
  if (root !== null) {
    act(() => root?.unmount());
  }
  container?.remove();
  root = null;
  container = null;
  delete (document as unknown as { hidden?: boolean }).hidden;
  vi.useRealTimers();
});

describe('useBackgroundAudio', () => {
  it('starts only while watching + enabled + playing and stops on disable/unmount', () => {
    const { adapter } = fakeAdapter(1);
    mount();
    render({ adapter, title: 'Daily English', watching: true, enabled: true });
    expect(mocks.start).toHaveBeenCalledTimes(1);
    expect(mocks.start).toHaveBeenCalledWith('Daily English');
    expect(mocks.stop).not.toHaveBeenCalled();

    render({ adapter, title: 'Daily English', watching: true, enabled: false });
    expect(mocks.stop).toHaveBeenCalledTimes(1);

    render({ adapter, title: 'Daily English', watching: true, enabled: true });
    expect(mocks.start).toHaveBeenCalledTimes(2);

    act(() => root?.unmount());
    root = null;
    expect(mocks.stop).toHaveBeenCalledTimes(2);
  });

  it('never starts in practice modes even while the video is playing', () => {
    const { adapter } = fakeAdapter(1);
    mount();
    render({ adapter, watching: false, enabled: true });
    expect(mocks.start).not.toHaveBeenCalled();
    expect(mocks.stop).not.toHaveBeenCalled();

    render({ adapter, watching: true, enabled: true });
    expect(mocks.start).toHaveBeenCalledTimes(1);
  });

  it('keeps one session across buffering and stops on pause/end', () => {
    const { adapter, emit } = fakeAdapter(1);
    mount();
    render({ adapter, watching: true, enabled: true });
    expect(mocks.start).toHaveBeenCalledTimes(1);

    emit(3);
    expect(mocks.start).toHaveBeenCalledTimes(1);
    expect(mocks.stop).not.toHaveBeenCalled();

    emit(2);
    expect(mocks.stop).toHaveBeenCalledTimes(1);

    emit(5);
    expect(mocks.stop).toHaveBeenCalledTimes(1);

    emit(1);
    expect(mocks.start).toHaveBeenCalledTimes(2);

    emit(0);
    expect(mocks.stop).toHaveBeenCalledTimes(2);
  });

  it('pauses the adapter when Android notification "Dừng" fires', () => {
    const { adapter } = fakeAdapter(1);
    mount();
    render({ adapter, watching: true, enabled: true });
    expect(mocks.start).toHaveBeenCalledTimes(1);
    expect(mocks.stopListener.current).not.toBeNull();

    act(() => {
      mocks.stopListener.current?.();
    });
    expect(adapter.pause).toHaveBeenCalledTimes(1);
    expect(mocks.stop).toHaveBeenCalledTimes(1);
  });

  it('reconciles on foreground return without auto-playing', () => {
    const { adapter, setStateSilently } = fakeAdapter(1);
    mount();
    render({ adapter, watching: true, enabled: true });
    expect(mocks.start).toHaveBeenCalledTimes(1);

    setStateSilently(2);
    act(() => {
      for (const cb of [...mocks.appListeners]) cb({ isActive: true });
    });
    expect(mocks.stop).toHaveBeenCalledTimes(1);
    expect(adapter.play).not.toHaveBeenCalled();

    setStateSilently(1);
    act(() => {
      for (const cb of [...mocks.appListeners]) cb({ isActive: true });
    });
    expect(mocks.start).toHaveBeenCalledTimes(2);
    expect(adapter.play).not.toHaveBeenCalled();
  });

  it('resumes once when the platform pauses the video on hidden', () => {
    const { adapter, emit } = fakeAdapter(1);
    const handle: { current: (() => boolean) | null } = { current: null };
    mount();
    render({
      adapter,
      watching: true,
      enabled: true,
      onHandle: (fn) => {
        handle.current = fn;
      },
    });
    expect(mocks.start).toHaveBeenCalledTimes(1);
    expect(handle.current?.()).toBe(false);

    setDocumentHidden(true);
    expect(handle.current?.()).toBe(true);
    expect(mocks.stop).not.toHaveBeenCalled();

    // Android WebView pauses the <video> right after visibilitychange hidden.
    emit(2);
    expect(adapter.play).toHaveBeenCalledTimes(1);
    expect(mocks.stop).not.toHaveBeenCalled();
    expect(handle.current?.()).toBe(true);

    // The resumed PLAYING state ends the hidden-resume window.
    emit(1);
    expect(handle.current?.()).toBe(false);
    expect(mocks.stop).not.toHaveBeenCalled();
    expect(mocks.start).toHaveBeenCalledTimes(1);

    // A later pause while still backgrounded is a genuine stop.
    emit(2);
    expect(adapter.play).toHaveBeenCalledTimes(1);
    expect(mocks.stop).toHaveBeenCalledTimes(1);
  });

  it('resumes via the fallback check when a hidden pause emits no state event', () => {
    vi.useFakeTimers();
    const { adapter, setStateSilently, emit } = fakeAdapter(1);
    const handle: { current: (() => boolean) | null } = { current: null };
    mount();
    render({
      adapter,
      watching: true,
      enabled: true,
      onHandle: (fn) => {
        handle.current = fn;
      },
    });

    setDocumentHidden(true);
    setStateSilently(2);
    expect(adapter.play).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(adapter.play).toHaveBeenCalledTimes(1);
    expect(mocks.stop).not.toHaveBeenCalled();

    emit(1);
    expect(handle.current?.()).toBe(false);
    expect(mocks.stop).not.toHaveBeenCalled();
  });

  it('resumes from the App background event when hidden events were missed', () => {
    const { adapter, setStateSilently } = fakeAdapter(1);
    mount();
    render({ adapter, watching: true, enabled: true });
    expect(mocks.start).toHaveBeenCalledTimes(1);

    documentHidden = true;
    setStateSilently(2);
    act(() => {
      for (const cb of [...mocks.appListeners]) cb({ isActive: false });
    });
    expect(adapter.play).toHaveBeenCalledTimes(1);
    expect(mocks.stop).not.toHaveBeenCalled();
  });

  it('does not resume when backgrounded while already paused', () => {
    const { adapter, emit } = fakeAdapter(2);
    mount();
    render({ adapter, watching: true, enabled: true });
    expect(mocks.start).not.toHaveBeenCalled();

    setDocumentHidden(true);
    emit(2);
    expect(adapter.play).not.toHaveBeenCalled();
    expect(mocks.start).not.toHaveBeenCalled();
    expect(mocks.stop).not.toHaveBeenCalled();
  });

  it('cancels the hidden-pause resume when notification "Dừng" fires', () => {
    const { adapter, emit } = fakeAdapter(1);
    mount();
    render({ adapter, watching: true, enabled: true });
    setDocumentHidden(true);

    act(() => {
      mocks.stopListener.current?.();
    });
    expect(adapter.pause).toHaveBeenCalledTimes(1);
    expect(mocks.stop).toHaveBeenCalledTimes(1);

    emit(2);
    expect(adapter.play).not.toHaveBeenCalled();
    expect(mocks.stop).toHaveBeenCalledTimes(1);
  });

  it('clears a pending resume on foreground return without playing', () => {
    const { adapter, setStateSilently } = fakeAdapter(1);
    mount();
    render({ adapter, watching: true, enabled: true });
    setDocumentHidden(true);
    setStateSilently(2);
    setDocumentHidden(false);
    expect(adapter.play).not.toHaveBeenCalled();
    expect(mocks.stop).toHaveBeenCalledTimes(1);
  });

  it('stops the session when the hidden-pause resume fails', () => {
    vi.useFakeTimers();
    const { adapter, emit } = fakeAdapter(1);
    const handle: { current: (() => boolean) | null } = { current: null };
    mount();
    render({
      adapter,
      watching: true,
      enabled: true,
      onHandle: (fn) => {
        handle.current = fn;
      },
    });
    setDocumentHidden(true);
    emit(2);
    expect(adapter.play).toHaveBeenCalledTimes(1);
    expect(mocks.stop).not.toHaveBeenCalled();
    expect(handle.current?.()).toBe(true);

    act(() => {
      vi.advanceTimersByTime(2_050);
    });
    expect(mocks.stop).toHaveBeenCalledTimes(1);
    expect(handle.current?.()).toBe(false);
  });

  it('keeps the session when playback became active silently before the resume timeout', () => {
    vi.useFakeTimers();
    const { adapter, emit, setStateSilently } = fakeAdapter(1);
    const handle: { current: (() => boolean) | null } = { current: null };
    mount();
    render({
      adapter,
      watching: true,
      enabled: true,
      onHandle: (fn) => {
        handle.current = fn;
      },
    });
    setDocumentHidden(true);
    emit(2);
    expect(adapter.play).toHaveBeenCalledTimes(1);
    // Playback recovered without emitting a PLAYING/BUFFERING event.
    setStateSilently(1);

    act(() => {
      vi.advanceTimersByTime(2_050);
    });
    expect(mocks.stop).not.toHaveBeenCalled();
    expect(handle.current?.()).toBe(false);
  });

  it('expires an unused hidden-pause window without stopping playback', () => {
    vi.useFakeTimers();
    const { adapter, emit } = fakeAdapter(1);
    const handle: { current: (() => boolean) | null } = { current: null };
    mount();
    render({
      adapter,
      watching: true,
      enabled: true,
      onHandle: (fn) => {
        handle.current = fn;
      },
    });
    setDocumentHidden(true);
    expect(handle.current?.()).toBe(true);
    act(() => {
      vi.advanceTimersByTime(1_600);
    });
    expect(handle.current?.()).toBe(false);
    expect(mocks.stop).not.toHaveBeenCalled();
    expect(adapter.play).not.toHaveBeenCalled();

    emit(2);
    expect(adapter.play).not.toHaveBeenCalled();
    expect(mocks.stop).toHaveBeenCalledTimes(1);
  });
});
