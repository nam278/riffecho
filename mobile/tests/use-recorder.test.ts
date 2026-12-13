// @vitest-environment happy-dom
/**
 * Mobile recorder auto-stop parity (owner 2026-12-14): like the
 * extension recorder, a take stops itself at the shared cap
 * `autoStopMs(riffDurationMs)` = min(15s, max(6s, segment + 2s)), and
 * a manual stop before the cap cancels the pending auto-stop.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PAUSE_SETTLE_MS } from '@riff/lib/recorder';

import type { RecordingHandle } from '@/platform/recorder';
import {
  useRecorder,
  type RecorderController,
  type UseRecorderOptions,
} from '@/state/use-recorder';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const stopHandle = vi.fn(async () => ({
  blob: new Blob(['audio']),
  mimeType: 'audio/mp4',
  durationMs: 0,
}));
const cancelHandle = vi.fn();
const startRecordingMock = vi.fn(
  async (): Promise<RecordingHandle> => ({
    stream: {} as MediaStream,
    onLevel: () => () => undefined,
    stop: stopHandle,
    cancel: cancelHandle,
  }),
);

vi.mock('@/platform/recorder', () => ({
  startRecording: (...args: unknown[]) => startRecordingMock(...(args as [])),
  pushLevel: (prev: number[], level: number) => [...prev, level],
}));

vi.mock('@/platform/mic-permission', () => ({
  checkMicPermission: async () => 'granted',
  requestMicPermission: async () => 'granted',
}));

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let controller: RecorderController | null = null;

function Probe(props: UseRecorderOptions) {
  controller = useRecorder(props);
  return null;
}

function mount(options: UseRecorderOptions): void {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  controller = null;
  act(() => {
    root?.render(createElement(Probe, options));
  });
}

async function startAndSettle(): Promise<void> {
  await act(async () => {
    void controller?.start();
    await vi.advanceTimersByTimeAsync(PAUSE_SETTLE_MS + 50);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  stopHandle.mockClear();
  cancelHandle.mockClear();
  startRecordingMock.mockClear();
  if (typeof URL.createObjectURL !== 'function') {
    URL.createObjectURL = () => 'blob:fake';
  }
  if (typeof URL.revokeObjectURL !== 'function') {
    URL.revokeObjectURL = () => undefined;
  }
});

afterEach(() => {
  if (root !== null) {
    act(() => root?.unmount());
  }
  container?.remove();
  root = null;
  container = null;
  vi.useRealTimers();
});

describe('useRecorder auto-stop (extension parity)', () => {
  it('stops itself at segment + 2s and exposes the cap', async () => {
    const onRecordingStop = vi.fn();
    mount({ riffDurationMs: 5_000, onRecordingStop });
    await startAndSettle();

    expect(controller?.stage).toBe('recording');
    expect(controller?.autoStopMs).toBe(7_000);
    expect(stopHandle).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(7_000);
    });
    expect(stopHandle).toHaveBeenCalledTimes(1);
    expect(controller?.stage).toBe('recorded');
    expect(onRecordingStop).toHaveBeenCalledTimes(1);
  });

  it('caps at the 15s ceiling for a long segment', async () => {
    mount({ riffDurationMs: 30_000 });
    await startAndSettle();
    expect(controller?.autoStopMs).toBe(15_000);
  });

  it('defaults to the 6s floor without a duration', async () => {
    mount({});
    await startAndSettle();
    expect(controller?.autoStopMs).toBe(6_000);
  });

  it('a manual stop before the cap cancels the pending auto-stop', async () => {
    mount({ riffDurationMs: 5_000 });
    await startAndSettle();

    await act(async () => {
      await controller?.stop();
    });
    expect(stopHandle).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(stopHandle).toHaveBeenCalledTimes(1);
    expect(controller?.stage).toBe('recorded');
  });
});
