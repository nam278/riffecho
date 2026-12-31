import { describe, expect, it, vi } from 'vitest';

import type { AiFetch } from '@/lib/ai';
import { bytesToBase64 } from '@/lib/base64';
import {
  DEFAULT_SETTINGS,
  type Index,
  type Settings,
} from '@/lib/storage';
import { synthesizeLookupTts } from '@/entrypoints/background/lookup-tts';

const WAV_BASE64 = bytesToBase64(
  new Uint8Array([82, 73, 70, 70, 4, 0, 0, 0, 87, 65, 86, 69]),
);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function ttsResponse(data = WAV_BASE64, mimeType = 'audio/wav'): Response {
  return jsonResponse({
    candidates: [
      { content: { parts: [{ inlineData: { mimeType, data } }] } },
    ],
  });
}

function settings(overrides: Partial<Settings> = {}): Settings {
  return {
    ...DEFAULT_SETTINGS,
    aiProvider: 'gemini',
    aiTtsEnabled: true,
    aiTtsVoice: 'Puck',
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

describe('background lookup TTS seam', () => {
  it('does not read the key or call the provider while the toggle is off', async () => {
    const storage = createStorage(settings({ aiTtsEnabled: false }));
    const fetchMock = vi.fn<AiFetch>();

    await expect(
      synthesizeLookupTts('hello', { storage, fetchImpl: fetchMock }),
    ).resolves.toEqual({ ok: false, reason: 'disabled' });
    expect(storage.getAiKey).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ignores the AI provider: non-Gemini aiProvider still uses the Gemini key (#232)', async () => {
    const storage = createStorage(settings({ aiProvider: 'opencode-go' }));
    const fetchMock = vi.fn<AiFetch>().mockResolvedValue(ttsResponse());

    await expect(
      synthesizeLookupTts('hello', { storage, fetchImpl: fetchMock }),
    ).resolves.toEqual({
      ok: true,
      audioBase64: WAV_BASE64,
      mimeType: 'audio/wav',
    });
    expect(storage.getAiKey).toHaveBeenCalledWith('gemini');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain(
      'generativelanguage.googleapis.com',
    );
  });

  it('reports a missing Gemini key without calling the provider', async () => {
    const storage = createStorage(settings(), null);
    const fetchMock = vi.fn<AiFetch>();

    await expect(
      synthesizeLookupTts('hello', { storage, fetchImpl: fetchMock }),
    ).resolves.toEqual({ ok: false, reason: 'not-configured' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends only the looked-up text with the stored voice and returns audio', async () => {
    const storage = createStorage(settings());
    const fetchMock = vi.fn<AiFetch>().mockResolvedValue(ttsResponse());

    await expect(
      synthesizeLookupTts('  hello there  ', {
        storage,
        fetchImpl: fetchMock,
      }),
    ).resolves.toEqual({
      ok: true,
      audioBase64: WAV_BASE64,
      mimeType: 'audio/wav',
    });

    expect(storage.getAiKey).toHaveBeenCalledWith('gemini');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent',
    );
    expect(init).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({
        'x-goog-api-key': 'gemini-key',
      }),
    });
    expect(JSON.parse(String(init?.body))).toMatchObject({
      contents: [{ role: 'user', parts: [{ text: 'hello there' }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } },
        },
      },
    });
  });

  it('uses the stored TTS model in the request URL', async () => {
    const storage = createStorage(
      settings({ aiTtsModel: 'gemini-3.8-flash-tts' }),
    );
    const fetchMock = vi.fn<AiFetch>().mockResolvedValue(ttsResponse());

    await synthesizeLookupTts('hello', { storage, fetchImpl: fetchMock });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent',
    );
  });

  it('falls back to the default TTS model for a stale stored id', async () => {
    const storage = createStorage(settings({ aiTtsModel: 'retired-tts' }));
    const fetchMock = vi.fn<AiFetch>().mockResolvedValue(ttsResponse());

    await synthesizeLookupTts('hello', { storage, fetchImpl: fetchMock });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent',
    );
  });

  it('wraps a raw PCM answer before returning it', async () => {
    const storage = createStorage(settings());
    const pcm = bytesToBase64(new Uint8Array([0, 0, 1, 0]));
    const fetchMock = vi
      .fn<AiFetch>()
      .mockResolvedValue(
        ttsResponse(pcm, 'audio/L16;codec=pcm;rate=24000'),
      );

    const result = await synthesizeLookupTts('hello', {
      storage,
      fetchImpl: fetchMock,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.mimeType).toBe('audio/wav');
      expect(result.audioBase64).not.toBe(pcm);
    }
  });

  it('maps quota, network and timeout failures to the fallback reason', async () => {
    const quota = vi
      .fn<AiFetch>()
      .mockResolvedValue(jsonResponse({ error: 'quota' }, 429));
    await expect(
      synthesizeLookupTts('hello', {
        storage: createStorage(settings()),
        fetchImpl: quota,
      }),
    ).resolves.toEqual({ ok: false, reason: 'failed' });

    const network = vi
      .fn<AiFetch>()
      .mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(
      synthesizeLookupTts('hello', {
        storage: createStorage(settings()),
        fetchImpl: network,
      }),
    ).resolves.toEqual({ ok: false, reason: 'failed' });

    const hanging = vi.fn<AiFetch>((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    });
    await expect(
      synthesizeLookupTts('hello', {
        storage: createStorage(settings()),
        fetchImpl: hanging,
        timeoutMs: 5,
      }),
    ).resolves.toEqual({ ok: false, reason: 'failed' });
  });

  it('does not call the provider for empty text or unreadable settings', async () => {
    const fetchMock = vi.fn<AiFetch>();
    await expect(
      synthesizeLookupTts('   ', {
        storage: createStorage(settings()),
        fetchImpl: fetchMock,
      }),
    ).resolves.toEqual({ ok: false, reason: 'failed' });

    const unreadable = {
      getIndex: vi.fn(async () => {
        throw new Error('storage');
      }),
      getAiKey: vi.fn(async () => 'key'),
    };
    await expect(
      synthesizeLookupTts('hello', {
        storage: unreadable,
        fetchImpl: fetchMock,
      }),
    ).resolves.toEqual({ ok: false, reason: 'failed' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the downloaded Kitten voice with zero key or network work when AI TTS is off', async () => {
    const storage = createStorage(settings({ aiTtsEnabled: false }));
    const fetchMock = vi.fn<AiFetch>();
    const localTts = {
      synthesize: vi.fn(async () => ({
        ok: true as const,
        audioBase64: 'S0lUVEVO',
        mimeType: 'audio/wav' as const,
      })),
    };

    await expect(
      synthesizeLookupTts('  hello  ', { storage, fetchImpl: fetchMock, localTts }),
    ).resolves.toEqual({
      ok: true,
      audioBase64: 'S0lUVEVO',
      mimeType: 'audio/wav',
      engine: 'kitten',
    });
    expect(storage.getAiKey).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(localTts.synthesize).toHaveBeenCalledWith('hello', {
      voice: 'Eleanor',
    });
  });

  it('passes the stored Kitten voice to the local engine', async () => {
    const localTts = {
      synthesize: vi.fn(async () => ({
        ok: true as const,
        audioBase64: 'S0lUVEVO',
        mimeType: 'audio/wav' as const,
      })),
    };
    await synthesizeLookupTts('hello', {
      storage: createStorage(settings({ aiTtsEnabled: false })),
      fetchImpl: vi.fn<AiFetch>(),
      localTts,
    });
    expect(localTts.synthesize).toHaveBeenCalledWith('hello', {
      voice: 'Eleanor',
    });
  });

  it('keeps Gemini first while it succeeds and skips the local voice', async () => {
    const storage = createStorage(settings());
    const fetchMock = vi.fn<AiFetch>().mockResolvedValue(ttsResponse());
    const localTts = {
      synthesize: vi.fn(async () => ({
        ok: true as const,
        audioBase64: 'S0lUVEVO',
        mimeType: 'audio/wav' as const,
      })),
    };

    await expect(
      synthesizeLookupTts('hello', { storage, fetchImpl: fetchMock, localTts }),
    ).resolves.toEqual({
      ok: true,
      audioBase64: WAV_BASE64,
      mimeType: 'audio/wav',
    });
    expect(localTts.synthesize).not.toHaveBeenCalled();
  });

  it('falls back to Kitten with the Gemini fallback hint when key is missing or Gemini fails', async () => {
    const localTts = {
      synthesize: vi.fn(async () => ({
        ok: true as const,
        audioBase64: 'S0lUVEVO',
        mimeType: 'audio/wav' as const,
      })),
    };

    const missingKey = await synthesizeLookupTts('hello', {
      storage: createStorage(settings(), null),
      fetchImpl: vi.fn<AiFetch>(),
      localTts,
    });
    expect(missingKey).toMatchObject({
      ok: true,
      engine: 'kitten',
      audioBase64: 'S0lUVEVO',
    });
    if (missingKey.ok) {
      expect(missingKey.hint).toContain('Chưa có key Google');
    }

    const failedGemini = await synthesizeLookupTts('hello', {
      storage: createStorage(settings()),
      fetchImpl: vi.fn<AiFetch>().mockRejectedValue(new Error('network')),
      localTts,
    });
    expect(failedGemini).toMatchObject({ ok: true, engine: 'kitten' });
    if (failedGemini.ok) {
      expect(failedGemini.hint).toContain('Google TTS không phản hồi');
    }
  });

  it('reports local-failed when the downloaded Kitten voice fails, else the prior reason', async () => {
    const failingLocal = {
      synthesize: vi.fn(async () => ({
        ok: false as const,
        reason: 'failed' as const,
      })),
    };
    await expect(
      synthesizeLookupTts('hello', {
        storage: createStorage(settings({ aiTtsEnabled: false })),
        fetchImpl: vi.fn<AiFetch>(),
        localTts: failingLocal,
      }),
    ).resolves.toEqual({ ok: false, reason: 'local-failed' });

    const unavailableLocal = {
      synthesize: vi.fn(async () => ({
        ok: false as const,
        reason: 'unavailable' as const,
      })),
    };
    await expect(
      synthesizeLookupTts('hello', {
        storage: createStorage(settings({ aiTtsEnabled: false })),
        fetchImpl: vi.fn<AiFetch>(),
        localTts: unavailableLocal,
      }),
    ).resolves.toEqual({ ok: false, reason: 'disabled' });
    await expect(
      synthesizeLookupTts('hello', {
        storage: createStorage(settings()),
        fetchImpl: vi.fn<AiFetch>().mockRejectedValue(new Error('down')),
        localTts: unavailableLocal,
      }),
    ).resolves.toEqual({ ok: false, reason: 'failed' });
  });
});
