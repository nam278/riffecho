// @vitest-environment happy-dom
/**
 * Mobile Máy nghe TinyASR selection and take lifecycle: the optional
 * on-device engine is chosen from Settings, keeps one engine across takes,
 * and disposes it on unmount.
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
  nextStartError: null as Error | null,
  sessions: [] as Array<{
    options: Options | null;
    stop: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
  }>,
  createEngine: vi.fn(),
}));

vi.mock('@/platform/gemini-live', () => ({
  GEMINI_ERROR_FAILED: 'failed',
  createGeminiLiveSession: vi.fn(),
}));
vi.mock('@/platform/speech-engine', () => ({
  osSpeechAvailability: async () => ({ available: true }),
  createOsSpeechSession: vi.fn(),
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
      options: null as Options | null,
      stop: vi.fn(async () => 'Hello world'),
      cancel: vi.fn(async () => undefined),
    };
    fake.sessions.push(session);
    return {
      start: async (options: Options) => {
        session.options = options;
        if (fake.nextStartError !== null) {
          const error = fake.nextStartError;
          fake.nextStartError = null;
          throw error;
        }
      },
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

const storage = {
  getIndex: async () => ({
    settings: { aiLivePreferAi: false, aiLiveTinyasr: true },
  }),
} as never;

let root: Root | null = null;
let view: LiveTranscriptView;

function Probe() {
  view = useLiveTranscript(storage);
  return null;
}

beforeEach(async () => {
  fake.engines = 0;
  fake.disposed = 0;
  fake.nextStartError = null;
  fake.sessions.length = 0;
  fake.createEngine.mockReset();
  root = createRoot(document.createElement('div'));
  await act(async () => {
    root?.render(createElement(Probe));
  });
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = null;
});

describe('mobile TinyASR engine selection', () => {
  it('selects TinyASR from Settings and reports it as supported', () => {
    expect(view.ready).toBe(true);
    expect(view.engine).toBe('tinyasr');
    expect(view.supported).toBe(true);
  });

  it('reuses one engine across takes and streams partials into the view', async () => {
    await act(async () => {
      await view.startSession({} as MediaStream);
    });
    expect(fake.engines).toBe(1);
    const first = fake.sessions[0];
    await act(async () => {
      first.options?.onInterim('Hello wor');
    });
    expect(view.interim).toBe('Hello wor');
    expect(view.status).toBe('listening');

    await act(async () => {
      await view.stopSession();
    });
    expect(view.status).toBe('done');
    expect(view.text).toBe('Hello world');

    await act(async () => {
      await view.startSession({} as MediaStream);
    });
    expect(fake.engines).toBe(1);
    expect(fake.sessions).toHaveLength(2);

    await act(async () => {
      await view.resetSession();
    });
    expect(fake.sessions[1].cancel).toHaveBeenCalledTimes(1);
    expect(fake.disposed).toBe(0);
  });

  it('surfaces an engine start failure without switching engines', async () => {
    fake.nextStartError = new Error(
      'Máy nghe TinyASR chưa có model — mở Cài đặt → Luyện tập để tải.',
    );
    await act(async () => {
      await view.startSession({} as MediaStream);
    });
    expect(view.status).toBe('error');
    expect(view.error).toBe(
      'Máy nghe TinyASR chưa có model — mở Cài đặt → Luyện tập để tải.',
    );
    expect(view.engine).toBe('tinyasr');
  });

  it('disposes the engine when the player unmounts', async () => {
    await act(async () => {
      await view.startSession({} as MediaStream);
    });
    await act(async () => {
      root?.unmount();
    });
    root = null;
    expect(fake.disposed).toBe(1);
  });
});
