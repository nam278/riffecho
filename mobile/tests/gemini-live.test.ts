import { describe, expect, it, vi } from 'vitest';

import {
  createGeminiLiveSession,
  mintGeminiLiveToken,
  probeGeminiKey,
  readServerText,
  type GeminiTokenStorage,
} from '@/platform/gemini-live';

vi.mock('@/platform/native-http', () => ({
  nativeFetch: async () => new Response('{"name":"auth_tokens/t"}'),
}));

function fakeStorage(input: {
  preferAi: boolean;
  key: string | null;
}): GeminiTokenStorage {
  return {
    getIndex: vi.fn(async () =>
      Promise.resolve({
        settings: {
          aiLivePreferAi: input.preferAi,
          aiLiveModel: 'gemini-3.5-transcribe-live',
        },
      }),
    ),
    getAiKey: vi.fn(async () => Promise.resolve(input.key)),
  } as unknown as GeminiTokenStorage;
}

describe('mintGeminiLiveToken', () => {
  it('makes no network call when Ưu tiên AI is off', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('must not be called');
    });
    const result = await mintGeminiLiveToken({
      storage: fakeStorage({ preferAi: false, key: 'secret-key' }),
      fetchImpl: fetchImpl as never,
    });
    expect(result).toEqual({ ok: false, reason: 'unsupported' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('makes no network call when no key is stored', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('must not be called');
    });
    const result = await mintGeminiLiveToken({
      storage: fakeStorage({ preferAi: true, key: null }),
      fetchImpl: fetchImpl as never,
    });
    expect(result).toEqual({ ok: false, reason: 'key-missing' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('sends the key only in the x-goog-api-key header and parses the token', async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers['x-goog-api-key']).toBe('secret-key');
      expect(String(init?.body ?? '')).not.toContain('secret-key');
      return new Response(JSON.stringify({ name: 'ephemeral-token' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await mintGeminiLiveToken({
      storage: fakeStorage({ preferAi: true, key: 'secret-key' }),
      fetchImpl: fetchImpl as never,
    });
    expect(result).toEqual({
      ok: true,
      token: 'ephemeral-token',
      modelId: 'gemini-3.5-transcribe-live',
    });
    const url = String(fetchImpl.mock.calls[0]?.[0] ?? '');
    expect(url).toContain('auth_tokens');
    expect(url).not.toContain('secret-key');
  });

  it('maps a 403 token rejection to key-invalid, never a token', async () => {
    const fetchImpl = vi.fn(async () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: 'bad key' }), { status: 403 }),
      ),
    );
    const result = await mintGeminiLiveToken({
      storage: fakeStorage({ preferAi: true, key: 'wrong-key' }),
      fetchImpl: fetchImpl as never,
    });
    expect(result).toEqual({ ok: false, reason: 'key-invalid' });
  });

  it('maps a 401 token rejection to key-invalid too', async () => {
    const fetchImpl = vi.fn(async () =>
      Promise.resolve(new Response('{}', { status: 401 })),
    );
    const result = await mintGeminiLiveToken({
      storage: fakeStorage({ preferAi: true, key: 'wrong-key' }),
      fetchImpl: fetchImpl as never,
    });
    expect(result).toEqual({ ok: false, reason: 'key-invalid' });
  });

  it('maps a provider 500 to failed, not key-invalid', async () => {
    const fetchImpl = vi.fn(async () =>
      Promise.resolve(new Response('{}', { status: 500 })),
    );
    const result = await mintGeminiLiveToken({
      storage: fakeStorage({ preferAi: true, key: 'secret-key' }),
      fetchImpl: fetchImpl as never,
    });
    expect(result).toEqual({ ok: false, reason: 'failed' });
  });

  it('maps a malformed token payload to failed', async () => {
    const fetchImpl = vi.fn(async () =>
      Promise.resolve(new Response(JSON.stringify({}), { status: 200 })),
    );
    const result = await mintGeminiLiveToken({
      storage: fakeStorage({ preferAi: true, key: 'secret-key' }),
      fetchImpl: fetchImpl as never,
    });
    expect(result).toEqual({ ok: false, reason: 'failed' });
  });
});

describe('probeGeminiKey', () => {
  it('distinguishes configured, missing, and read-failed', async () => {
    await expect(
      probeGeminiKey(fakeStorage({ preferAi: true, key: 'k' })),
    ).resolves.toBe('configured');
    await expect(
      probeGeminiKey(fakeStorage({ preferAi: true, key: null })),
    ).resolves.toBe('missing');
    const broken = {
      getIndex: vi.fn(async () => {
        throw new Error('boom');
      }),
      getAiKey: vi.fn(async () => {
        throw new Error('boom');
      }),
    } as unknown as GeminiTokenStorage;
    await expect(probeGeminiKey(broken)).resolves.toBe('read-failed');
  });
});

describe('readServerText', () => {
  it('passes text frames through', async () => {
    await expect(readServerText('{"setupComplete":true}')).resolves.toBe(
      '{"setupComplete":true}',
    );
  });

  it('decodes ArrayBuffer frames', async () => {
    const buffer = new TextEncoder().encode('{"setupComplete":true}').buffer;
    await expect(readServerText(buffer)).resolves.toBe(
      '{"setupComplete":true}',
    );
  });

  it('reads Blob frames (the default binaryType delivery)', async () => {
    const blob = new Blob(['{"setupComplete":true}'], { type: 'text/plain' });
    await expect(readServerText(blob)).resolves.toBe(
      '{"setupComplete":true}',
    );
  });

  it('returns null for anything else', async () => {
    await expect(readServerText(42)).resolves.toBeNull();
    await expect(readServerText(null)).resolves.toBeNull();
    await expect(readServerText({})).resolves.toBeNull();
  });
});

describe('createGeminiLiveSession prebuffer', () => {
  it('sends the whole 15 s take when setup completes only at the end', async () => {
    const port: { onmessage?: (event: { data: ArrayBuffer }) => void } = {};
    const node = () => ({ connect: () => undefined, disconnect: () => undefined });
    class FakeContext {
      state = 'running';
      sampleRate = 16_000;
      destination = {};
      audioWorklet = { addModule: async () => undefined };
      createMediaStreamSource = node;
      createGain = () => ({ ...node(), gain: { value: 1 } });
      resume = async () => undefined;
      close = async () => undefined;
    }
    class FakeSocket {
      static OPEN = 1;
      static current: FakeSocket;
      readyState = 1;
      sent: string[] = [];
      onopen?: () => void;
      onmessage?: (event: { data: string }) => void;
      constructor() {
        FakeSocket.current = this;
      }
      send(data: string) {
        this.sent.push(data);
      }
      close() {}
    }
    vi.stubGlobal('window', {
      AudioContext: FakeContext,
      setTimeout,
      clearTimeout,
    });
    vi.stubGlobal('AudioWorkletNode', function () {
      return { ...node(), port };
    });
    vi.stubGlobal('WebSocket', FakeSocket);
    try {
      const session = createGeminiLiveSession({
        storage: fakeStorage({ preferAi: true, key: 'k' }),
      });
      await session.start({
        stream: {} as MediaStream,
        onInterim: vi.fn(),
        onLive: vi.fn(),
        onError: vi.fn(),
      });
      // 100 ms chunks up to the recorder's cap, the first one marked.
      for (let index = 0; index < 150; index += 1) {
        port.onmessage?.({
          data: new Uint8Array([index === 0 ? 7 : 0, 0]).buffer,
        });
      }
      FakeSocket.current.onopen?.();
      FakeSocket.current.onmessage?.({ data: '{"setupComplete":{}}' });
      await vi.waitFor(() =>
        expect(FakeSocket.current.sent.length).toBeGreaterThan(1),
      );
      const audio = FakeSocket.current.sent
        .map((message) => JSON.parse(message) as Record<string, never>)
        .filter((message) => 'realtimeInput' in message);
      expect(audio).toHaveLength(150);
      expect(JSON.stringify(audio[0])).toContain('BwA=');
      await session.cancel();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
