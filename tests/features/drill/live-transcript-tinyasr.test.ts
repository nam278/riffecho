// @vitest-environment happy-dom
/**
 * TinyASR branch of the extension Máy nghe hook, with the WASM worker edge
 * replaced by a deterministic fake so the React state contract is pinned.
 */
import { createElement } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Callbacks = {
  onUpdate: (parts: { finals: string[]; interim: string; text: string }) => void;
  onReady?: () => void;
  onError: (message: string) => void;
};

const fake = vi.hoisted(() => ({
  engines: 0,
  disposed: 0,
  callbacks: null as Callbacks | null,
  resolveReady: null as null | (() => void),
  rejectReady: null as null | ((error: unknown) => void),
  resolveStop: null as null | ((text: string) => void),
  cancel: vi.fn(),
  stop: vi.fn(),
}));

vi.mock('@/lib/tinyasr/engine', () => {
  class FakeTinyasrEngineError extends Error {
    readonly kind: string;
    constructor(kind: string) {
      super(kind);
      this.kind = kind;
    }
  }
  class FakeTinyasrEngine {
    constructor() {
      fake.engines += 1;
    }
    startTake(_stream: unknown, callbacks: Callbacks) {
      fake.callbacks = callbacks;
      const ready = new Promise<void>((resolve, reject) => {
        fake.resolveReady = resolve;
        fake.rejectReady = reject;
      });
      const stop = new Promise<string>((resolve) => {
        fake.resolveStop = resolve;
      });
      fake.stop.mockImplementation(() => stop);
      return {
        ready,
        stop: () => stop,
        cancel: fake.cancel,
      };
    }
    dispose() {
      fake.disposed += 1;
    }
  }
  return {
    TinyasrEngine: FakeTinyasrEngine,
    TinyasrEngineError: FakeTinyasrEngineError,
    tinyasrEngineErrorMessage: (error: unknown) =>
      (error instanceof FakeTinyasrEngineError &&
        error.kind === 'model-missing') ||
      (error as { kind?: unknown } | null)?.kind === 'model-missing'
        ? 'Máy nghe TinyASR chưa có model — mở Cài đặt → Luyện tập để tải.'
        : 'Máy nghe TinyASR gặp lỗi — bản ghi vẫn nằm trên máy.',
  };
});

vi.mock('@/lib/tinyasr/model', () => ({
  createIndexedDbTinyasrStore: () => ({ read: async () => null }),
}));

import {
  useLiveTranscript,
  type LiveTranscriptController,
} from '@/features/drill/hooks/useLiveTranscript';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let live: LiveTranscriptController;
let root: Root;

function Probe() {
  live = useLiveTranscript({ enabled: true, engine: 'tinyasr' });
  return null;
}

beforeEach(async () => {
  fake.engines = 0;
  fake.disposed = 0;
  fake.callbacks = null;
  fake.resolveReady = null;
  fake.rejectReady = null;
  fake.resolveStop = null;
  fake.cancel.mockReset();
  fake.stop.mockReset();
  vi.stubGlobal('chrome', {
    runtime: {
      getURL: (path: string) => `chrome-extension://test/${path}`,
    },
  });
  root = createRoot(document.createElement('div'));
  await act(async () => root.render(createElement(Probe)));
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe('extension TinyASR live transcript', () => {
  it('streams partials, marks listening on ready and settles on stop', async () => {
    await act(async () => live.start({} as MediaStream));
    expect(live.status).toBe('connecting');
    await act(async () => {
      fake.callbacks?.onUpdate({
        finals: ['Hello'],
        interim: 'wor',
        text: 'Hello wor',
      });
    });
    expect(live.status).toBe('listening');
    expect(live.finals).toEqual(['Hello']);
    expect(live.interim).toBe('wor');

    await act(async () => {
      fake.resolveReady?.();
      await Promise.resolve();
    });
    expect(live.status).toBe('listening');

    await act(async () => {
      live.stop();
      fake.resolveStop?.('Hello world');
      await Promise.resolve();
    });
    expect(live.status).toBe('done');
    expect(live.text).toBe('Hello world');
    expect(fake.cancel).not.toHaveBeenCalled();
  });

  it('maps a missing model to the settings hint', async () => {
    await act(async () => live.start({} as MediaStream));
    // The mocked engine namespace is replaced; use a plain error that the
    // mocked mapper maps by its kind marker.
    const error = Object.assign(new Error('model-missing'), {
      kind: 'model-missing',
    });
    await act(async () => {
      fake.rejectReady?.(error);
      await Promise.resolve();
    });
    expect(live.status).toBe('error');
    expect(live.error).toBe(
      'Máy nghe TinyASR chưa có model — mở Cài đặt → Luyện tập để tải.',
    );
  });

  it('disposes the TinyASR worker when the panel unmounts', async () => {
    await act(async () => live.start({} as MediaStream));
    expect(fake.engines).toBe(1);
    await act(async () => root.unmount());
    expect(fake.disposed).toBe(1);
    // Recreate a root for afterEach cleanup.
    root = createRoot(document.createElement('div'));
  });
});
