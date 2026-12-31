// @vitest-environment happy-dom
/**
 * Mobile `/btw` voice input: the selected Máy nghe engine receives the mic
 * stream, partials compose into the draft, and closing/hiding the sheet stops
 * listening and releases the microphone.
 */
import { createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { BtwVoiceView } from '@riff/lib/btw-voice';
import type { LiveTranscriptEngine } from '@riff/lib/live-transcribe';

type LiveStatus = 'idle' | 'connecting' | 'listening' | 'done' | 'error';

const fake = vi.hoisted(() => ({
  live: {
    ready: true,
    supported: true,
    engine: 'device' as LiveTranscriptEngine,
    status: 'idle' as LiveStatus,
    interim: '',
    text: '',
    error: null as string | null,
    startSession: vi.fn(),
    stopSession: vi.fn(),
    resetSession: vi.fn(),
    controls: null as null | {
      set: (patch: {
        status?: LiveStatus;
        interim?: string;
        text?: string;
        error?: string | null;
      }) => void;
    },
  },
  tinyasrStatus: 'ready' as string,
  checkMicPermission: vi.fn(),
  requestMicPermission: vi.fn(),
  getUserMedia: vi.fn(),
  streams: [] as Array<{ stop: ReturnType<typeof vi.fn> }>,
}));

vi.mock('@/state/use-live-transcript', async () => {
  const React = await import('react');
  return {
    useLiveTranscript: () => {
      const [status, setStatus] = React.useState<LiveStatus>(fake.live.status);
      const [interim, setInterim] = React.useState(fake.live.interim);
      const [text, setText] = React.useState(fake.live.text);
      const [error, setError] = React.useState<string | null>(fake.live.error);
      fake.live.controls = {
        set: (patch) => {
          if (patch.status !== undefined) {
            setStatus(patch.status);
            fake.live.status = patch.status;
          }
          if (patch.interim !== undefined) {
            setInterim(patch.interim);
            fake.live.interim = patch.interim;
          }
          if (patch.text !== undefined) {
            setText(patch.text);
            fake.live.text = patch.text;
          }
          if (patch.error !== undefined) {
            setError(patch.error);
            fake.live.error = patch.error;
          }
        },
      };
      return {
        ready: fake.live.ready,
        supported: fake.live.supported,
        engine: fake.live.engine,
        status,
        interim,
        text,
        error,
        startSession: fake.live.startSession,
        stopSession: fake.live.stopSession,
        resetSession: fake.live.resetSession,
      };
    },
  };
});
vi.mock('@/state/use-tinyasr-model', () => ({
  useTinyasrModel: () => ({ status: fake.tinyasrStatus }),
}));
vi.mock('@/platform/mic-permission', () => ({
  checkMicPermission: fake.checkMicPermission,
  requestMicPermission: fake.requestMicPermission,
}));

import { useBtwVoice } from '@/state/use-btw-voice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const storage = {} as never;
let root: Root | null = null;
let voice: BtwVoiceView | null = null;
let latestDraft = '';

function Harness(props: {
  open?: boolean;
  initialDraft?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(props.initialDraft ?? '');
  latestDraft = draft;
  voice = useBtwVoice(storage, {
    open: props.open ?? true,
    draft,
    onDraftChange: (value) => setDraft(value),
    disabled: props.disabled ?? false,
  });
  return null;
}

async function render(
  props: Parameters<typeof Harness>[0] = {},
): Promise<void> {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root?.render(createElement(Harness, props)));
}

async function flush(times = 4): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

beforeEach(() => {
  fake.live.ready = true;
  fake.live.supported = true;
  fake.live.engine = 'device';
  fake.live.status = 'idle';
  fake.live.interim = '';
  fake.live.text = '';
  fake.live.error = null;
  fake.live.startSession.mockReset();
  fake.live.startSession.mockResolvedValue(undefined);
  fake.live.stopSession.mockReset();
  fake.live.stopSession.mockResolvedValue('');
  fake.live.resetSession.mockReset();
  fake.live.resetSession.mockResolvedValue(undefined);
  fake.live.controls = null;
  fake.tinyasrStatus = 'ready';
  fake.checkMicPermission.mockReset();
  fake.checkMicPermission.mockResolvedValue('granted');
  fake.requestMicPermission.mockReset();
  fake.requestMicPermission.mockResolvedValue('granted');
  fake.streams = [];
  fake.getUserMedia.mockReset();
  fake.getUserMedia.mockImplementation(async () => {
    const track = { stop: vi.fn() };
    fake.streams.push(track);
    return { getTracks: () => [track] };
  });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: fake.getUserMedia },
  });
  latestDraft = '';
  voice = null;
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('mobile /btw voice', () => {
  it('asks permission, streams to the selected engine and composes the draft', async () => {
    fake.checkMicPermission.mockResolvedValue('prompt');
    await render({ initialDraft: 'why is' });

    await act(async () => voice?.start());
    await flush();

    expect(fake.checkMicPermission).toHaveBeenCalledTimes(1);
    expect(fake.requestMicPermission).toHaveBeenCalledTimes(1);
    expect(fake.getUserMedia).toHaveBeenCalledTimes(1);
    expect(fake.live.startSession).toHaveBeenCalledWith(
      expect.objectContaining({ getTracks: expect.any(Function) }),
    );
    expect(voice?.active).toBe(true);
    expect(voice?.statusLine).toBe('Đang khởi động nhận dạng…');

    await act(async () => {
      fake.live.controls?.set({
        status: 'listening',
        interim: 'this a riff',
      });
    });
    expect(latestDraft).toBe('why is this a riff');
    expect(voice?.statusLine).toBe('Đang nghe — bấm Dừng khi nói xong.');
    expect(voice?.transcript).toBe('this a riff');

    await act(async () => voice?.stop());
    expect(fake.live.stopSession).toHaveBeenCalledTimes(1);
    expect(voice?.stopping).toBe(true);

    await act(async () => {
      fake.live.controls?.set({
        status: 'done',
        interim: '',
        text: 'this a riff?',
      });
    });
    expect(latestDraft).toBe('why is this a riff?');
    expect(voice?.active).toBe(false);
    expect(fake.live.resetSession).toHaveBeenCalled();
    expect(fake.streams[0]?.stop).toHaveBeenCalledTimes(1);
  });

  it('shows the chosen engine disclosure and TinyASR model hint', async () => {
    fake.live.engine = 'tinyasr';
    fake.tinyasrStatus = 'missing';
    await render();

    expect(voice?.disclosure).toContain('TinyASR');
    expect(voice?.hint).toContain('Model TinyASR chưa tải');
    expect(voice?.engine).toBe('tinyasr');
  });

  it('reports missing permission without opening a stream', async () => {
    fake.checkMicPermission.mockResolvedValue('prompt');
    fake.requestMicPermission.mockResolvedValue('prompt');
    await render();

    await act(async () => voice?.start());
    await flush();

    expect(fake.getUserMedia).not.toHaveBeenCalled();
    expect(fake.live.startSession).not.toHaveBeenCalled();
    expect(voice?.error).toContain('Cần quyền micro');
    expect(voice?.active).toBe(false);
  });

  it('reports a missing microphone from getUserMedia', async () => {
    fake.getUserMedia.mockRejectedValue(
      Object.assign(new Error('none'), { name: 'NotFoundError' }),
    );
    await render();

    await act(async () => voice?.start());
    await flush();

    expect(voice?.error).toContain('Không tìm thấy micro');
    expect(voice?.active).toBe(false);
  });

  it('keeps the mic disabled when the selected engine is unsupported', async () => {
    fake.live.supported = false;
    await render();

    expect(voice?.supported).toBe(false);
    expect(voice?.hint).toContain('chưa hỗ trợ');
    await act(async () => voice?.start());
    await flush();
    expect(fake.getUserMedia).not.toHaveBeenCalled();
  });

  it('cancels listening when the Máy nghe engine changes', async () => {
    await render();
    await act(async () => voice?.start());
    await flush();
    await act(async () => {
      fake.live.controls?.set({ status: 'listening', interim: 'hello' });
    });
    expect(voice?.active).toBe(true);

    fake.live.engine = 'tinyasr';
    await act(async () => root?.render(createElement(Harness, {})));

    expect(voice?.active).toBe(false);
    expect(voice?.engine).toBe('tinyasr');
    expect(fake.streams[0]?.stop).toHaveBeenCalledTimes(1);
    expect(fake.live.resetSession).toHaveBeenCalled();
  });

  it('cancels when closed, hidden or unmounted', async () => {
    await render();
    await act(async () => voice?.start());
    await flush();
    await act(async () => {
      fake.live.controls?.set({ status: 'listening', interim: 'hello' });
    });
    expect(voice?.active).toBe(true);

    await act(async () =>
      root?.render(createElement(Harness, { open: false })),
    );
    expect(voice?.active).toBe(false);
    expect(fake.streams[0]?.stop).toHaveBeenCalledTimes(1);
    expect(fake.live.resetSession).toHaveBeenCalled();

    await act(async () =>
      root?.render(createElement(Harness, { open: true })),
    );
    await act(async () => voice?.start());
    await flush();
    await act(async () => {
      fake.live.controls?.set({ status: 'listening', interim: 'hello' });
    });

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(voice?.active).toBe(false);
    expect(fake.streams[1]?.stop).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });
});
