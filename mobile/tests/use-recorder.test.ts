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

const mic = vi.hoisted(() => ({
  check: vi.fn(async () => 'granted'),
  request: vi.fn(async () => 'granted'),
}));

vi.mock('@/platform/mic-permission', () => ({
  checkMicPermission: () => mic.check(),
  requestMicPermission: () => mic.request(),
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
  mic.check.mockImplementation(async () => 'granted');
  mic.request.mockImplementation(async () => 'granted');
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

  it('surfaces pause-timeout copy when the video will not pause', async () => {
    mount({
      pauseBeforeRecord: async () => {
        throw new Error('pause-timeout');
      },
    });
    await act(async () => {
      void controller?.start();
      await vi.advanceTimersByTimeAsync(PAUSE_SETTLE_MS + 50);
    });
    expect(controller?.stage).toBe('error');
    expect(controller?.errorKind).toBe('pause-timeout');
    expect(controller?.errorMessage).toContain('Không dừng được video');
    expect(startRecordingMock).not.toHaveBeenCalled();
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

  it('surfaces the extension copy when the take cannot play', async () => {
    class RejectingAudio {
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      pause(): void {}
      play(): Promise<void> {
        return Promise.reject(new Error('NotAllowedError'));
      }
    }
    const originalAudio = globalThis.Audio;
    (globalThis as { Audio: typeof Audio }).Audio =
      RejectingAudio as unknown as typeof Audio;
    try {
      mount({ riffDurationMs: 5_000 });
      await startAndSettle();
      await act(async () => {
        await controller?.stop();
      });
      expect(controller?.stage).toBe('recorded');

      await act(async () => {
        controller?.toggleTakePlayback();
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(controller?.isPlayingTake).toBe(false);
      expect(controller?.takePlaybackError).toContain(
        'Không phát được bản ghi',
      );
    } finally {
      (globalThis as { Audio: typeof Audio }).Audio = originalAudio;
    }
  });
});

describe('useRecorder stop and permission edges', () => {
  it('still ends the live session when the recorder fails to stop', async () => {
    const onRecordingStop = vi.fn();
    stopHandle.mockRejectedValueOnce(new Error('MediaRecorder failed'));
    mount({ onRecordingStop });
    await startAndSettle();
    await act(async () => {
      await controller?.stop();
    });
    expect(controller?.stage).toBe('error');
    expect(onRecordingStop).toHaveBeenCalledTimes(1);
  });

  it('records when only speech recognition is denied', async () => {
    mic.check.mockImplementation(async () => 'denied');
    mic.request.mockImplementation(async () => 'denied');
    mount({});
    await startAndSettle();
    expect(controller?.stage).toBe('recording');
    expect(controller?.permission).toBe('granted');
  });

  it('reports denied when the microphone itself refuses', async () => {
    mic.check.mockImplementation(async () => 'denied');
    mic.request.mockImplementation(async () => 'denied');
    startRecordingMock.mockRejectedValueOnce(
      Object.assign(new Error('no'), { name: 'NotAllowedError' }),
    );
    mount({});
    await startAndSettle();
    expect(controller?.stage).toBe('error');
    expect(controller?.errorKind).toBe('denied');
    expect(controller?.permission).toBe('denied');
  });

  it('does not start recording when the page is hidden after the prompt', async () => {
    mic.check.mockImplementation(async () => 'prompt');
    mount({});
    const hidden = vi
      .spyOn(document, 'hidden', 'get')
      .mockReturnValue(true);
    try {
      await startAndSettle();
      expect(startRecordingMock).not.toHaveBeenCalled();
      expect(controller?.stage).toBe('idle');
    } finally {
      hidden.mockRestore();
    }
  });

  it('drops the take when the page hid while the recorder was starting', async () => {
    let hiddenNow = false;
    const hidden = vi
      .spyOn(document, 'hidden', 'get')
      .mockImplementation(() => hiddenNow);
    startRecordingMock.mockImplementationOnce(async () => {
      hiddenNow = true;
      return {
        stream: {} as MediaStream,
        onLevel: () => () => undefined,
        stop: stopHandle,
        cancel: cancelHandle,
      };
    });
    const onRecordingStart = vi.fn();
    try {
      mount({ onRecordingStart });
      await startAndSettle();
      expect(cancelHandle).toHaveBeenCalledTimes(1);
      expect(controller?.stage).toBe('idle');
      expect(onRecordingStart).not.toHaveBeenCalled();
    } finally {
      hidden.mockRestore();
    }
  });
});
