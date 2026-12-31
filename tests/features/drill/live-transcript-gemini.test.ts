// @vitest-environment happy-dom
/**
 * Gemini Máy nghe after Dừng: the server gets a short window to finish, and
 * what it had only sent as a partial is still what it heard.
 */
import { createElement } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  LIVE_TRANSCRIBE_SETUP_TIMEOUT_MS,
  LIVE_TRANSCRIBE_STOP_WAIT_MS,
  useLiveTranscript,
  type LiveTranscriptController,
} from '@/features/drill/hooks/useLiveTranscript';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

class FakeSocket {
  static current: FakeSocket;
  static CONNECTING = 0;
  static OPEN = 1;
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  sent: string[] = [];
  constructor() {
    FakeSocket.current = this;
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {}
}

const node = () => ({ connect() {}, disconnect() {} });
class FakeAudioContext {
  sampleRate = 16_000;
  state = 'running';
  destination = {};
  audioWorklet = { addModule: async () => {} };
  createMediaStreamSource = node;
  createGain = () => ({ ...node(), gain: { value: 1 } });
  resume = async () => {};
  close = async () => {};
}
class FakeWorkletNode {
  static current: FakeWorkletNode;
  port: { onmessage: ((event: { data: ArrayBuffer }) => void) | null } = {
    onmessage: null,
  };
  constructor() {
    FakeWorkletNode.current = this;
  }
  connect() {}
  disconnect() {}
}

let live: LiveTranscriptController;
let root: Root;

async function server(message: object) {
  await act(async () => {
    FakeSocket.current.onmessage?.({ data: JSON.stringify(message) });
  });
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('AudioWorkletNode', FakeWorkletNode);
  vi.stubGlobal('chrome', {
    runtime: {
      getURL: (path: string) => path,
      sendMessage: async () => ({
        ok: true,
        token: 't',
        modelId: 'gemini-3.5-transcribe-live',
      }),
    },
  });
  function Probe() {
    live = useLiveTranscript({ enabled: true, engine: 'gemini' });
    return null;
  }
  root = createRoot(document.createElement('div'));
  await act(async () => root.render(createElement(Probe)));
  await act(async () => live.start({} as MediaStream));
  await act(() => vi.advanceTimersByTimeAsync(0));
  await server({ setupComplete: true });
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const partial = (text: string) =>
  server({ serverContent: { interimInputTranscription: { text } } });

describe('Gemini words after Dừng', () => {
  it('keeps a partial not finalised within the stop window', async () => {
    await partial('climate talks');
    await act(async () => live.stop());
    await act(() => vi.advanceTimersByTimeAsync(LIVE_TRANSCRIBE_STOP_WAIT_MS));

    expect(live.status).toBe('done');
    expect(live.text).toBe('climate talks');
  });

  it('keeps the words and hints when the server errors while finishing', async () => {
    await partial('climate talks');
    await act(async () => live.stop());
    await server({ error: { message: 'boom' } });

    expect(live.status).toBe('done');
    expect(live.text).toBe('climate talks');
    expect(live.error).toContain('Không kết nối được');
  });

  it('shows the error when nothing was heard', async () => {
    await act(async () => live.stop());
    await server({ error: { message: 'boom' } });

    expect(live.status).toBe('error');
    expect(live.text).toBe('');
  });
});

describe('audio captured before the session is set up', () => {
  it('is all sent, as long as setup is still allowed to take', async () => {
    await act(async () => live.start({} as MediaStream));
    await act(() => vi.advanceTimersByTimeAsync(0));
    const chunks = LIVE_TRANSCRIBE_SETUP_TIMEOUT_MS / 100;
    for (let index = 0; index < chunks; index += 1) {
      FakeWorkletNode.current.port.onmessage?.({ data: new ArrayBuffer(2) });
    }

    await server({ setupComplete: true });

    expect(
      FakeSocket.current.sent.filter((data) => data.includes('"audio"')),
    ).toHaveLength(chunks);
  });
});
