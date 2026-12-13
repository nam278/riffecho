import { describe, expect, it, vi } from 'vitest';

import {
  geminiKeyConfigured,
  mintGeminiLiveToken,
  readServerText,
  type GeminiTokenStorage,
} from '@/platform/gemini-live';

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

describe('geminiKeyConfigured', () => {
  it('reflects key presence and swallows storage failures', async () => {
    await expect(
      geminiKeyConfigured(fakeStorage({ preferAi: true, key: 'k' })),
    ).resolves.toBe(true);
    await expect(
      geminiKeyConfigured(fakeStorage({ preferAi: true, key: null })),
    ).resolves.toBe(false);
    const broken = {
      getIndex: vi.fn(async () => {
        throw new Error('boom');
      }),
      getAiKey: vi.fn(async () => {
        throw new Error('boom');
      }),
    } as unknown as GeminiTokenStorage;
    await expect(geminiKeyConfigured(broken)).resolves.toBe(false);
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
