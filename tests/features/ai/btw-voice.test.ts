// @vitest-environment happy-dom
/**
 * Extension `/btw` voice input: the chosen Máy nghe engine drives the live
 * transcript, spoken words compose into the draft only, and closing or hiding
 * the surface releases the microphone.
 */
import { act, createElement, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { BtwVoiceView } from '@/lib/btw-voice';
import type { LiveTranscriptEngine } from '@/lib/live-transcribe';

type LiveStatus = 'idle' | 'connecting' | 'listening' | 'done' | 'error';

const fake = vi.hoisted(() => ({
  provider: {
    ready: true,
    preferAi: false,
    tinyasr: false,
    supportsLiveTranscription: true,
  },
  tinyasrStatus: 'ready' as string,
  availability: 'available' as string | null,
  live: {
    status: 'idle' as LiveStatus,
    text: '',
    error: null as string | null,
    availability: 'available' as string | null,
    start: vi.fn(),
    stop: vi.fn(),
    clear: vi.fn(),
    controls: null as null | {
      set: (patch: {
        status?: LiveStatus;
        text?: string;
        error?: string | null;
      }) => void;
    },
  },
  micPermission: 'granted' as string,
  requestPermission: vi.fn(),
  cancelWait: vi.fn(),
  closePage: vi.fn(),
  queryMicPermission: vi.fn(),
  microphoneFeatureAllowed: vi.fn(),
  waitForYouTubeTabActive: vi.fn(),
  deviceSupport: true,
  getUserMedia: vi.fn(),
  streams: [] as Array<{ stop: ReturnType<typeof vi.fn> }>,
}));

vi.mock('@/features/ai/hooks/useAiProviderPreference', () => ({
  useAiProviderPreference: () => fake.provider,
}));
vi.mock('@/features/tinyasr/useTinyasrModel', () => ({
  useTinyasrModel: () => ({ status: fake.tinyasrStatus }),
}));
vi.mock('@/lib/device-speech', () => ({
  resolveDeviceSpeechSupport: () => ({ onDevice: fake.deviceSupport }),
}));
vi.mock('@/features/drill/hooks/recorder/use-mic-permission', () => ({
  useMicPermission: () => ({
    micPermission: fake.micPermission,
    requestPermission: fake.requestPermission,
    cancelWait: fake.cancelWait,
    closePage: fake.closePage,
  }),
}));
vi.mock('@/features/drill/hooks/recorder/recorder-browser', () => ({
  microphoneFeatureAllowed: fake.microphoneFeatureAllowed,
  queryMicPermission: fake.queryMicPermission,
  waitForYouTubeTabActive: fake.waitForYouTubeTabActive,
}));
vi.mock('@/features/drill/hooks/useLiveTranscript', async () => {
  const React = await import('react');
  return {
    useLiveTranscript: ({ engine }: { engine: LiveTranscriptEngine }) => {
      const [status, setStatus] = React.useState<LiveStatus>(fake.live.status);
      const [text, setText] = React.useState(fake.live.text);
      const [error, setError] = React.useState<string | null>(
        fake.live.error,
      );
      fake.live.controls = {
        set: (patch) => {
          if (patch.status !== undefined) setStatus(patch.status);
          if (patch.text !== undefined) setText(patch.text);
          if (patch.error !== undefined) setError(patch.error);
          if (patch.status !== undefined) fake.live.status = patch.status;
          if (patch.text !== undefined) fake.live.text = patch.text;
          if (patch.error !== undefined) fake.live.error = patch.error;
        },
      };
      return {
        status,
        text,
        error,
        availability: fake.live.availability,
        engine,
        start: fake.live.start,
        stop: fake.live.stop,
        clear: fake.live.clear,
      };
    },
  };
});

import { useBtwVoice } from '@/features/ai/hooks/useBtwVoice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
let voice: BtwVoiceView | null = null;
let latestDraft = '';
let draftCalls: string[] = [];

function Harness(props: {
  open?: boolean;
  initialDraft?: string;
  disabled?: boolean;
  surface?: 'panel' | 'popup';
  inPageFrame?: boolean;
}) {
  const [draft, setDraft] = useState(props.initialDraft ?? '');
  latestDraft = draft;
  useEffect(() => {
    void draft;
  }, [draft]);
  const next = useBtwVoice({
    open: props.open ?? true,
    draft,
    onDraftChange: (value) => {
      draftCalls.push(value);
      setDraft(value);
    },
    disabled: props.disabled ?? false,
    surface: props.surface ?? 'panel',
    inPageFrame: props.inPageFrame ?? false,
  });
  voice = next;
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
  fake.provider = {
    ready: true,
    preferAi: false,
    tinyasr: false,
    supportsLiveTranscription: true,
  };
  fake.tinyasrStatus = 'ready';
  fake.availability = 'available';
  fake.live.status = 'idle';
  fake.live.text = '';
  fake.live.error = null;
  fake.live.availability = 'available';
  fake.live.start.mockReset();
  fake.live.stop.mockReset();
  fake.live.clear.mockReset();
  fake.live.controls = null;
  fake.micPermission = 'granted';
  fake.requestPermission.mockReset();
  fake.requestPermission.mockResolvedValue({
    kind: 'granted',
    pageOpened: false,
  });
  fake.cancelWait.mockReset();
  fake.closePage.mockReset();
  fake.queryMicPermission.mockReset();
  fake.queryMicPermission.mockResolvedValue('granted');
  fake.microphoneFeatureAllowed.mockReset();
  fake.microphoneFeatureAllowed.mockReturnValue(true);
  fake.waitForYouTubeTabActive.mockReset();
  fake.waitForYouTubeTabActive.mockResolvedValue(true);
  fake.deviceSupport = true;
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
  draftCalls = [];
  voice = null;
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('extension /btw voice', () => {
  it.each([
    [{ preferAi: false, tinyasr: false }, 'device'],
    [{ preferAi: false, tinyasr: true }, 'tinyasr'],
    [{ preferAi: true, tinyasr: true }, 'gemini'],
  ] as const)('follows the Máy nghe selection (%o -> %s)', async (patch, expected) => {
    fake.provider = { ...fake.provider, ...patch };
    await render();

    expect(voice?.engine).toBe(expected);
  });

  it('composes partials into the draft and settles the final text on stop', async () => {
    await render({ initialDraft: 'why is' });

    await act(async () => voice?.start());
    await flush();

    expect(fake.requestPermission).toHaveBeenCalledTimes(1);
    expect(fake.getUserMedia).toHaveBeenCalledTimes(1);
    expect(fake.live.start).toHaveBeenCalledWith(
      expect.objectContaining({ getTracks: expect.any(Function) }),
    );
    expect(voice?.active).toBe(true);
    expect(voice?.requesting).toBe(false);

    await act(async () => {
      fake.live.controls?.set({
        status: 'listening',
        text: 'this a riff',
      });
    });
    expect(latestDraft).toBe('why is this a riff');
    expect(voice?.statusLine).toBe('Đang nghe — bấm Dừng khi nói xong.');

    await act(async () => voice?.stop());
    expect(voice?.stopping).toBe(true);
    expect(fake.live.stop).toHaveBeenCalledTimes(1);

    await act(async () => {
      fake.live.controls?.set({
        status: 'done',
        text: 'this a riff?',
      });
    });
    expect(latestDraft).toBe('why is this a riff?');
    expect(voice?.active).toBe(false);
    expect(voice?.stopping).toBe(false);
    expect(fake.live.clear).toHaveBeenCalled();
    expect(fake.streams[0]?.stop).toHaveBeenCalledTimes(1);
  });

  it('surfaces an engine error without falling back or dropping heard text', async () => {
    await render({ initialDraft: 'please' });
    await act(async () => voice?.start());
    await flush();
    await act(async () => {
      fake.live.controls?.set({
        status: 'error',
        text: 'explain',
        error: 'Gemini Live lỗi kết nối',
      });
    });

    expect(latestDraft).toBe('please explain');
    expect(voice?.error).toBe('Gemini Live lỗi kết nối');
    expect(voice?.active).toBe(false);
    expect(fake.live.clear).toHaveBeenCalled();
  });

  it('reports a denied or blocked microphone before opening a stream', async () => {
    fake.requestPermission.mockResolvedValue({ kind: 'denied' });
    await render();
    await act(async () => voice?.start());
    await flush();

    expect(fake.getUserMedia).not.toHaveBeenCalled();
    expect(fake.live.start).not.toHaveBeenCalled();
    expect(voice?.error).toContain('Chưa được cấp quyền micro');
  });

  it('stops a blocked in-page policy before asking for permission', async () => {
    fake.microphoneFeatureAllowed.mockReturnValue(false);
    await render({ inPageFrame: true });
    await act(async () => voice?.start());
    await flush();

    expect(fake.requestPermission).not.toHaveBeenCalled();
    expect(voice?.error).toContain('side panel Chrome');
  });

  it('uses an existing grant in the popup without opening the permission tab', async () => {
    fake.queryMicPermission.mockResolvedValue('prompt');
    await render({ surface: 'popup' });
    await act(async () => voice?.start());
    await flush();

    expect(fake.requestPermission).not.toHaveBeenCalled();
    expect(fake.getUserMedia).not.toHaveBeenCalled();
    expect(voice?.error).toContain('side panel Chrome');

    fake.queryMicPermission.mockResolvedValue('granted');
    await act(async () => voice?.start());
    await flush();

    expect(fake.getUserMedia).toHaveBeenCalledTimes(1);
    expect(fake.live.start).toHaveBeenCalledTimes(1);
  });

  it('hints why the popup cannot use the microphone when it is not granted', async () => {
    fake.micPermission = 'prompt';
    await render({ surface: 'popup' });
    expect(voice?.hint).toContain('side panel Chrome');

    fake.micPermission = 'granted';
    await act(async () => root?.render(createElement(Harness, { surface: 'popup' })));
    expect(voice?.hint).toBeNull();
  });

  it('cancels and releases the stream when hidden or closed', async () => {
    await render();
    await act(async () => voice?.start());
    await flush();
    expect(voice?.active).toBe(true);
    await act(async () => {
      fake.live.controls?.set({ status: 'listening', text: 'hello' });
    });

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(voice?.active).toBe(false);
    expect(fake.streams[0]?.stop).toHaveBeenCalledTimes(1);
    expect(fake.live.clear).toHaveBeenCalled();

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    await act(async () => root?.unmount());
    root = null;
    await render();
    await act(async () => voice?.start());
    await flush();
    await act(async () => root?.unmount());
    root = null;
    expect(fake.streams[1]?.stop).toHaveBeenCalledTimes(1);
  });
});
