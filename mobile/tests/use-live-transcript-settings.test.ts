// @vitest-environment happy-dom
/**
 * Mobile Máy nghe engine choice stays live: Settings writes re-probe the
 * engine without an app restart, each take re-reads the choice before
 * starting, and switching engines cancels the active session and releases
 * the TinyASR worker.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Options = {
  stream: MediaStream;
  onInterim: (text: string) => void;
  onLive: () => void;
  onError: (message: string) => void;
};

const fake = vi.hoisted(() => ({
  engines: 0,
  disposed: 0,
  sessions: [] as Array<{
    cancel: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }>,
}));

vi.mock('@/platform/gemini-live', () => ({
  GEMINI_ERROR_FAILED: 'failed',
  createGeminiLiveSession: vi.fn(),
}));
vi.mock('@/platform/speech-engine', () => ({
  osSpeechAvailability: async () => ({ available: true }),
  createOsSpeechSession: () => ({
    start: async () => undefined,
    stop: async () => '',
    cancel: async () => undefined,
  }),
}));
vi.mock('@/platform/tinyasr-live', () => ({
  createTinyasrEngine: () => {
    fake.engines += 1;
    return {
      dispose: () => {
        fake.disposed += 1;
      },
    };
  },
  createTinyasrLiveSession: () => {
    const session = {
      cancel: vi.fn(async () => undefined),
      stop: vi.fn(async () => 'Hello world'),
    };
    fake.sessions.push(session);
    return {
      start: async (_options: Options) => undefined,
      stop: session.stop,
      cancel: session.cancel,
    };
  },
}));

import {
  useLiveTranscript,
  type LiveTranscriptView,
} from '@/state/use-live-transcript';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const state = {
  settings: { aiLivePreferAi: false, aiLiveTinyasr: false },
  watchers: new Set<() => void>(),
  unsubscribed: 0,
};

const storage = {
  getIndex: async () => ({ settings: { ...state.settings } }),
  watchSettings: (listener: () => void) => {
    state.watchers.add(listener);
    return () => {
      state.watchers.delete(listener);
      state.unsubscribed += 1;
    };
  },
} as never;

let root: Root | null = null;
let view: LiveTranscriptView;

function Probe() {
  view = useLiveTranscript(storage);
  return null;
}

async function justify(): Promise<void> {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

function writeSettings(next: typeof state.settings, notify = true) {
  state.settings = next;
  if (notify) {
    for (const listener of [...state.watchers]) listener();
  }
}

beforeEach(async () => {
  state.settings = { aiLivePreferAi: false, aiLiveTinyasr: false };
  state.watchers.clear();
  state.unsubscribed = 0;
  fake.engines = 0;
  fake.disposed = 0;
  fake.sessions.length = 0;
  root = createRoot(document.createElement('div'));
  await act(async () => {
    root?.render(createElement(Probe));
  });
  await justify();
});

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
  }
  root = null;
});

describe('mobile Máy nghe engine settings', () => {
  it('switches engines when a settings write is observed, without remounting', async () => {
    expect(view.engine).toBe('device');

    await act(async () => {
      writeSettings({ aiLivePreferAi: false, aiLiveTinyasr: true });
    });
    await justify();

    expect(view.engine).toBe('tinyasr');
    expect(view.supported).toBe(true);
  });

  it('re-reads the engine choice before the next take even if the watcher missed it', async () => {
    writeSettings({ aiLivePreferAi: false, aiLiveTinyasr: true }, false);

    await act(async () => {
      await view.startSession({} as MediaStream);
    });
    await justify();

    expect(view.engine).toBe('tinyasr');
    expect(fake.engines).toBe(1);
    expect(fake.sessions).toHaveLength(1);
  });

  it('cancels the active take and disposes the TinyASR worker on engine change', async () => {
    writeSettings({ aiLivePreferAi: false, aiLiveTinyasr: true });
    await justify();
    await act(async () => {
      await view.startSession({} as MediaStream);
    });
    await justify();
    expect(view.status).toBe('listening');
    expect(fake.engines).toBe(1);

    await act(async () => {
      writeSettings({ aiLivePreferAi: false, aiLiveTinyasr: false });
    });
    await justify();

    expect(view.engine).toBe('device');
    expect(view.status).toBe('idle');
    expect(fake.sessions[0]?.cancel).toHaveBeenCalledTimes(1);
    expect(fake.disposed).toBe(1);
  });

  it('unsubscribes from settings writes on unmount', async () => {
    expect(state.watchers.size).toBe(1);
    await act(async () => root?.unmount());
    root = null;
    expect(state.watchers.size).toBe(0);
    expect(state.unsubscribed).toBe(1);
  });
});
