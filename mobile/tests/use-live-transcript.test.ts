// @vitest-environment happy-dom
/**
 * Máy nghe session state (mobile spec §6.5): a stopping take belongs to its
 * own sentence, and a failure that arrives while stopping is still shown.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Engine = {
  options: {
    onInterim: (text: string) => void;
    onError: (message: string) => void;
  };
  settle: (text: string) => void;
};

const engines = vi.hoisted(() => [] as unknown[]);

vi.mock('@/platform/gemini-live', () => ({
  GEMINI_ERROR_FAILED: 'failed',
  createGeminiLiveSession: () => {
    let resolve: (text: string) => void = () => undefined;
    const engine = {
      options: undefined as unknown,
      settle: (text: string) => resolve(text),
      start: async (options: unknown) => {
        engine.options = options;
      },
      stop: () =>
        new Promise<string>((done) => {
          resolve = done;
        }),
      cancel: async () => undefined,
    };
    engines.push(engine);
    return engine;
  },
}));

vi.mock('@/platform/speech-engine', () => ({
  osSpeechAvailability: async () => ({ available: true }),
  createOsSpeechSession: vi.fn(),
}));

import {
  useLiveTranscript,
  type LiveTranscriptView,
} from '@/state/use-live-transcript';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const storage = {
  getIndex: async () => ({ settings: { aiLivePreferAi: true } }),
} as never;

let root: Root | null = null;
let view: LiveTranscriptView;

function Probe() {
  view = useLiveTranscript(storage);
  return null;
}

const engine = (index: number) => engines[index] as Engine;

async function start() {
  await act(async () => {
    await view.startSession({} as MediaStream);
  });
}

beforeEach(async () => {
  engines.length = 0;
  root = createRoot(document.createElement('div'));
  await act(async () => {
    root?.render(createElement(Probe));
  });
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = null;
});

describe('useLiveTranscript stop', () => {
  it('settles the final text of the take', async () => {
    await start();
    let done!: Promise<string>;
    await act(async () => {
      done = view.stopSession();
    });
    await act(async () => {
      engine(0).settle('the words');
      await done;
    });
    expect(view.status).toBe('done');
    expect(view.text).toBe('the words');
  });

  it('drops late text of an old session after a reset and a new start', async () => {
    await start();
    let done!: Promise<string>;
    await act(async () => {
      done = view.stopSession();
    });
    await act(async () => {
      await view.resetSession();
    });
    await start();
    await act(async () => {
      engine(0).settle('old sentence');
      await done;
    });
    expect(view.status).toBe('listening');
    expect(view.text).toBe('');
  });

  it('surfaces an error raised while stopping', async () => {
    await start();
    let done!: Promise<string>;
    await act(async () => {
      done = view.stopSession();
    });
    await act(async () => {
      engine(0).options.onError('Key không đúng');
      engine(0).settle('');
      await done;
    });
    expect(view.status).toBe('error');
    expect(view.error).toBe('Key không đúng');
  });

  it('keeps heard text done when the error is raised while stopping', async () => {
    await start();
    let done!: Promise<string>;
    await act(async () => {
      done = view.stopSession();
    });
    await act(async () => {
      engine(0).options.onError('Key không đúng');
      engine(0).settle('the words');
      await done;
    });
    expect(view.status).toBe('done');
    expect(view.text).toBe('the words');
    expect(view.error).toBe('Key không đúng');
  });

  it('stays in error when the session failed before stop', async () => {
    await start();
    await act(async () => {
      engine(0).options.onInterim('half a');
      engine(0).options.onError('Mất kết nối');
    });
    let done!: Promise<string>;
    await act(async () => {
      done = view.stopSession();
    });
    await act(async () => {
      engine(0).settle('half a');
      await done;
    });
    expect(view.status).toBe('error');
  });

  it('ignores partials that arrive after stop', async () => {
    await start();
    await act(async () => {
      void view.stopSession();
    });
    await act(async () => {
      engine(0).options.onInterim('late partial');
    });
    expect(view.interim).toBe('');
  });
});
