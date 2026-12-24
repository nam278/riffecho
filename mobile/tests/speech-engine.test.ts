import { beforeEach, describe, expect, it, vi } from 'vitest';

// The engine schedules its grace/teardown waits via `window.setTimeout`;
// in the node test env, point `window` at the global timers.
vi.stubGlobal('window', globalThis);

type Listener = (event: never) => void;
const listeners = new Map<string, Listener>();
const remove = vi.fn(() => Promise.resolve());
const start = vi.fn(() => Promise.resolve(undefined));
const stop = vi.fn(() => Promise.resolve());

vi.mock('@capgo/capacitor-speech-recognition', () => ({
  SpeechRecognition: {
    start: (...args: unknown[]) => start(...(args as [])),
    stop: () => stop(),
    getLastPartialResult: vi.fn(() =>
      Promise.resolve({ available: false, text: '' }),
    ),
    addListener: vi.fn((event: string, cb: Listener) => {
      listeners.set(event, cb);
      return Promise.resolve({ remove });
    }),
    available: vi.fn(() => Promise.resolve({ available: true })),
    checkPermissions: vi.fn(() =>
      Promise.resolve({ speechRecognition: 'granted' }),
    ),
    isOnDeviceRecognitionAvailable: vi.fn(() =>
      Promise.resolve({ available: true }),
    ),
  },
}));

import { createOsSpeechSession } from '@/platform/speech-engine';

describe('createOsSpeechSession cancel races', () => {
  beforeEach(() => {
    listeners.clear();
    remove.mockClear();
    start.mockClear();
    start.mockImplementation(() => Promise.resolve(undefined));
    stop.mockClear();
    stop.mockImplementation(() => Promise.resolve());
  });

  it('cancel during the start grace window rejects cancelled without onError', async () => {
    const session = createOsSpeechSession();
    const onError = vi.fn();
    const startPromise = session.start({
      language: 'en-US',
      onPartial: vi.fn(),
      onError,
    });
    const settled = expect(startPromise).rejects.toThrow('cancelled');
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    await session.cancel();
    await settled;
    expect(onError).not.toHaveBeenCalled();
  });

  it('cancel during legacy-retry teardown never calls native start again', async () => {
    start.mockRejectedValueOnce(new Error('modern dead'));
    const session = createOsSpeechSession();
    const onError = vi.fn();
    const startPromise = session.start({
      language: 'en-US',
      onPartial: vi.fn(),
      onError,
    });
    const settled = expect(startPromise).rejects.toThrow('cancelled');
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    // Let the catch reach the teardown wait, then cancel + release it.
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });
    await session.cancel();
    listeners.get('readyForNextSession')?.({} as never);
    await settled;
    expect(start).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('stop while still starting stops the native recognizer and never retries', async () => {
    const session = createOsSpeechSession();
    const onError = vi.fn();
    const startPromise = session.start({
      language: 'en-US',
      onPartial: vi.fn(),
      onError,
    });
    const settled = expect(startPromise).rejects.toThrow('cancelled');
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    await session.stop();
    expect(stop).toHaveBeenCalledTimes(1);
    await settled;
    expect(start).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('stop reports a start that had already failed, event or rejection', async () => {
    for (const fail of ['rejection', 'event'] as const) {
      start.mockClear();
      if (fail === 'rejection') {
        start.mockRejectedValueOnce(new Error('modern dead'));
      }
      const session = createOsSpeechSession();
      const onError = vi.fn();
      const settled = expect(
        session.start({ language: 'en-US', onPartial: vi.fn(), onError }),
      ).rejects.toThrow('cancelled');
      await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
      if (fail === 'event') {
        listeners.get('error')?.({ code: 'E7', message: 'x' } as never);
      }
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
      expect(onError).not.toHaveBeenCalled();
      await session.stop();
      listeners.get('readyForNextSession')?.({} as never);
      await settled;
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(
        fail === 'event'
          ? 'Máy nghe không khởi động được (E7).'
          : 'Máy nghe không khởi động được.',
      );
    }
  });

  it('stop keeps quiet about a first try once the retry has heard words', async () => {
    start.mockRejectedValueOnce(new Error('modern dead'));
    const session = createOsSpeechSession();
    const onError = vi.fn();
    const onPartial = vi.fn();
    const settled = expect(
      session.start({ language: 'en-US', onPartial, onError }),
    ).rejects.toThrow('cancelled');
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    listeners.get('readyForNextSession')?.({} as never);
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(2));
    listeners.get('partialResults')?.({ matches: ['hello there'] } as never);
    expect(onPartial).toHaveBeenCalled();
    await expect(session.stop()).resolves.toBe('hello there');
    listeners.get('readyForNextSession')?.({} as never);
    await settled;
    expect(onError).not.toHaveBeenCalled();
  });

  it('healthy start still resolves after the grace window', async () => {
    const session = createOsSpeechSession();
    const onError = vi.fn();
    const startPromise = session.start({
      language: 'en-US',
      onPartial: vi.fn(),
      onError,
    });
    await expect(startPromise).resolves.toBeUndefined();
    expect(start).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });
});
