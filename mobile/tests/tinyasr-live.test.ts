import { afterEach, describe, expect, it, vi } from 'vitest';

import { TinyasrEngineError } from '@riff/lib/tinyasr/engine';
import type { TinyasrEngine } from '@riff/lib/tinyasr/engine';

import { createTinyasrLiveSession } from '@/platform/tinyasr-live';

afterEach(() => {
  vi.restoreAllMocks();
});

function fakeEngine(options: { ready?: Promise<void>; stopText?: string } = {}) {
  const callbacks = { current: null as null | Parameters<TinyasrEngine['startTake']>[1] };
  const take = {
    ready: options.ready ?? Promise.resolve(),
    stop: vi.fn(async () => options.stopText ?? 'Hello world'),
    cancel: vi.fn(),
  };
  const engine = {
    startTake: vi.fn((_stream: MediaStream, next: typeof callbacks.current) => {
      callbacks.current = next;
      return take;
    }),
  };
  return { engine: engine as unknown as TinyasrEngine, take, callbacks };
}

describe('mobile TinyASR live session', () => {
  it('streams parts, fires live, and settles the final text on stop', async () => {
    const { engine, callbacks, take } = fakeEngine();
    const session = createTinyasrLiveSession(engine);
    const onInterim = vi.fn();
    const onLive = vi.fn();
    const onError = vi.fn();

    await session.start({
      stream: {} as MediaStream,
      onInterim,
      onLive,
      onError,
    });
    callbacks.current?.onUpdate({
      finals: ['Hello'],
      interim: 'wor',
      text: 'Hello wor',
    });
    callbacks.current?.onReady?.();
    expect(onInterim).toHaveBeenCalledWith('Hello wor');
    expect(onLive).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();

    await expect(session.stop()).resolves.toBe('Hello world');
    expect(take.stop).toHaveBeenCalledTimes(1);
  });

  it('maps a missing model ready failure to the settings hint', async () => {
    const { engine } = fakeEngine({
      ready: Promise.reject(new TinyasrEngineError('model-missing')),
    });
    const session = createTinyasrLiveSession(engine);
    await expect(
      session.start({
        stream: {} as MediaStream,
        onInterim: vi.fn(),
        onLive: vi.fn(),
        onError: vi.fn(),
      }),
    ).rejects.toThrow('Máy nghe TinyASR chưa có model');
  });

  it('cancels the take and stops forwarding callbacks after close', async () => {
    const { engine, callbacks, take } = fakeEngine();
    const session = createTinyasrLiveSession(engine);
    const onInterim = vi.fn();
    await session.start({
      stream: {} as MediaStream,
      onInterim,
      onLive: vi.fn(),
      onError: vi.fn(),
    });
    await session.cancel();
    expect(take.cancel).toHaveBeenCalledTimes(1);
    callbacks.current?.onUpdate({ finals: [], interim: 'late', text: 'late' });
    expect(onInterim).not.toHaveBeenCalled();
  });
});
