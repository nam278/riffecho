import { describe, expect, it, vi } from 'vitest';

import type { AiFetch } from '@/lib/ai';
import {
  DEFAULT_SETTINGS,
  type Index,
  type Settings,
} from '@/lib/storage';
import { mintLiveTranscribeToken } from '@/entrypoints/background/live-transcribe';

const NOW = new Date('2026-12-06T10:00:00.000Z');

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function settings(overrides: Partial<Settings> = {}): Settings {
  return {
    ...DEFAULT_SETTINGS,
    aiProvider: 'gemini',
    // v1.33: Gemini Live is opt-in; the device engine never mints a token.
    aiLivePreferAi: true,
    ...overrides,
  };
}

function createStorage(value: Settings, key: string | null = 'gemini-key') {
  const index: Index = { version: 1, videoIds: [], settings: value };
  return {
    getIndex: vi.fn(async () => index),
    getAiKey: vi.fn(async () => key),
  };
}

describe('background live transcription token seam', () => {
  it('never mints while the on-device engine is selected', async () => {
    const storage = createStorage(
      settings({ aiLivePreferAi: false, aiLiveProvider: 'gemini' }),
      'x',
    );
    const fetchMock = vi.fn<AiFetch>();

    await expect(
      mintLiveTranscribeToken({ storage, fetchImpl: fetchMock, now: NOW }),
    ).resolves.toEqual({ ok: false, reason: 'unsupported' });
    expect(storage.getAiKey).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a missing Gemini key without calling the provider', async () => {
    const storage = createStorage(settings(), null);
    const fetchMock = vi.fn<AiFetch>();

    await expect(
      mintLiveTranscribeToken({ storage, fetchImpl: fetchMock, now: NOW }),
    ).resolves.toEqual({ ok: false, reason: 'key-missing' });
    expect(storage.getAiKey).toHaveBeenCalledWith('gemini');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('mints with Gemini while the main chat provider cannot listen', async () => {
    const storage = createStorage(
      settings({ aiProvider: 'opencode-go' }),
    );
    const fetchMock = vi.fn<AiFetch>(async () =>
      jsonResponse({ name: 'authenticationTokens/live' }),
    );

    await expect(
      mintLiveTranscribeToken({ storage, fetchImpl: fetchMock, now: NOW }),
    ).resolves.toEqual({
      ok: true,
      token: 'authenticationTokens/live',
      modelId: 'gemini-3.5-transcribe-live',
    });

    expect(storage.getAiKey).toHaveBeenCalledWith('gemini');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports the missing Gemini key without a main Gemini provider', async () => {
    const storage = createStorage(
      settings({ aiProvider: 'opencode-go' }),
      null,
    );
    const fetchMock = vi.fn<AiFetch>();

    await expect(
      mintLiveTranscribeToken({ storage, fetchImpl: fetchMock, now: NOW }),
    ).resolves.toEqual({ ok: false, reason: 'key-missing' });
    expect(storage.getAiKey).toHaveBeenCalledWith('gemini');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to the documented live model for a stale stored id', async () => {
    const storage = createStorage(
      settings({ aiLiveModel: 'retired-live-model' }),
    );
    const fetchMock = vi.fn<AiFetch>(async () =>
      jsonResponse({ name: 'authenticationTokens/abc123' }),
    );

    await expect(
      mintLiveTranscribeToken({ storage, fetchImpl: fetchMock, now: NOW }),
    ).resolves.toEqual({
      ok: true,
      token: 'authenticationTokens/abc123',
      modelId: 'gemini-3.5-transcribe-live',
    });

    const init = fetchMock.mock.calls[0]?.[1];
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      bidiGenerateContentSetup: {
        model: 'models/gemini-3.5-transcribe-live',
      },
    });
  });

  it('ignores the legacy live provider field, keeping Gemini as the opt-in engine', async () => {
    const storage = createStorage(
      settings({ aiProvider: 'gemini', aiLiveProvider: 'future-live' }),
    );
    const fetchMock = vi.fn<AiFetch>(async () =>
      jsonResponse({ name: 'authenticationTokens/abc123' }),
    );

    await expect(
      mintLiveTranscribeToken({ storage, fetchImpl: fetchMock, now: NOW }),
    ).resolves.toEqual({
      ok: true,
      token: 'authenticationTokens/abc123',
      modelId: 'gemini-3.5-transcribe-live',
    });
    expect(storage.getAiKey).toHaveBeenCalledWith('gemini');
  });

  it('mints a token with the key only in the request header', async () => {
    const storage = createStorage(settings());
    const fetchMock = vi.fn<AiFetch>(async () =>
      jsonResponse({ name: 'authenticationTokens/abc123' }),
    );

    await expect(
      mintLiveTranscribeToken({ storage, fetchImpl: fetchMock, now: NOW }),
    ).resolves.toEqual({
      ok: true,
      token: 'authenticationTokens/abc123',
      modelId: 'gemini-3.5-transcribe-live',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/auth_tokens',
    );
    expect(init).toMatchObject({ method: 'POST' });
    const headers = init?.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('gemini-key');
    expect(headers['Content-Type']).toBe('application/json');
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      uses: 1,
      expireTime: '2026-12-06T10:30:00.000Z',
      newSessionExpireTime: '2026-12-06T10:01:00.000Z',
      bidiGenerateContentSetup: {
        model: 'models/gemini-3.5-transcribe-live',
        generationConfig: { responseModalities: ['TEXT'] },
        inputAudioTranscription: { languageCodes: ['en-US'] },
      },
    });
    expect(String(init?.body)).not.toContain('gemini-key');
    expect(String(url)).not.toContain('gemini-key');
  });

  it('maps a missing token to a failed provisioning result', async () => {
    const storage = createStorage(settings());
    const fetchMock = vi.fn<AiFetch>(async () => jsonResponse({}));

    await expect(
      mintLiveTranscribeToken({ storage, fetchImpl: fetchMock, now: NOW }),
    ).resolves.toEqual({ ok: false, reason: 'failed' });
  });

  it('maps provider errors and network failures to failed', async () => {
    const storage = createStorage(settings());
    const providerError = vi.fn<AiFetch>(async () =>
      jsonResponse({ error: { message: 'quota' } }, 429),
    );
    await expect(
      mintLiveTranscribeToken({
        storage,
        fetchImpl: providerError,
        now: NOW,
      }),
    ).resolves.toEqual({ ok: false, reason: 'failed' });

    const network = vi.fn<AiFetch>(async () => {
      throw new TypeError('offline');
    });
    await expect(
      mintLiveTranscribeToken({ storage, fetchImpl: network, now: NOW }),
    ).resolves.toEqual({ ok: false, reason: 'failed' });
  });

  it('times out a hanging token request', async () => {
    const storage = createStorage(settings());
    const fetchMock = vi.fn<AiFetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'));
          });
        }),
    );

    await expect(
      mintLiveTranscribeToken({
        storage,
        fetchImpl: fetchMock,
        timeoutMs: 10,
        now: NOW,
      }),
    ).resolves.toEqual({ ok: false, reason: 'failed' });
  });
});
