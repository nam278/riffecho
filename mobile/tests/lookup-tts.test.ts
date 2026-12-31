/**
 * Mobile lookup pronunciation (#183): the Gemini gate matrix
 * (disabled / not-configured / failed / ok) and the
 * speaker fallback orchestration (Gemini first, OS voice on any
 * fallback, failed note only when the OS voice also refuses). Open
 * sheet never auto-speaks — only `playLookupPronunciation` sounds.
 */
import { describe, expect, it, vi } from 'vitest';

import type { LookupTtsResponse } from '@riff/lib/lookup';

import {
  playLookupPronunciation,
  synthesizeMobileLookupTts,
  type LookupTtsSettingsSnapshot,
} from '@/state/lookup-tts';

function settings(
  overrides: Partial<LookupTtsSettingsSnapshot> = {},
): LookupTtsSettingsSnapshot {
  return {
    aiTtsEnabled: true,
    aiTtsVoice: 'Kore',
    aiTtsModel: 'gemini-3.8-flash-lite-tts',
    kittenTtsVoice: 'Eleanor',
    ...overrides,
  };
}

function storageWithKey(key: string | null) {
  return { getAiKey: vi.fn(async () => key) };
}

const geminiAudioPayload = {
  candidates: [
    {
      content: {
        parts: [
          {
            inlineData: { data: 'AAECAwQ=', mimeType: 'audio/wav' },
          },
        ],
      },
    },
  ],
};

describe('synthesizeMobileLookupTts', () => {
  it('disabled toggle short-circuits before key or network', async () => {
    const storage = storageWithKey('test-key');
    const fetchImpl = vi.fn(async () => new Response('{}'));
    const response = await synthesizeMobileLookupTts('hello', {
      storage,
      settings: settings({ aiTtsEnabled: false }),
      fetchImpl,
    });
    expect(response).toEqual({ ok: false, reason: 'disabled' });
    expect(storage.getAiKey).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('uses the Gemini key: the snapshot carries no AI-tab provider at all (#232)', async () => {
    const storage = storageWithKey('test-key');
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify(geminiAudioPayload), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const response = await synthesizeMobileLookupTts('hello', {
      storage,
      settings: settings(),
      fetchImpl,
    });
    expect(response.ok).toBe(true);
    expect(storage.getAiKey).toHaveBeenCalledWith('gemini');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('enabled Gemini without a key is not-configured', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}'));
    const response = await synthesizeMobileLookupTts('hello', {
      storage: storageWithKey(null),
      settings: settings(),
      fetchImpl,
    });
    expect(response).toEqual({ ok: false, reason: 'not-configured' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('returns normalised Gemini audio on success', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify(geminiAudioPayload), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const response = await synthesizeMobileLookupTts('hello', {
      storage: storageWithKey('test-key'),
      settings: settings(),
      fetchImpl,
    });
    expect(response.ok).toBe(true);
    if (response.ok) {
      expect(response.audioBase64).toBe('AAECAwQ=');
      expect(response.mimeType).toBe('audio/wav');
    }
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('defaults to the 500-char lookup cap when no maxLength is passed (#223)', async () => {
    let requestBody: string | undefined;
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      requestBody = init?.body as string;
      return new Response(JSON.stringify(geminiAudioPayload), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    const longText = `${'x'.repeat(400)}${'y'.repeat(400)}`;
    const response = await synthesizeMobileLookupTts(longText, {
      storage: storageWithKey('test-key'),
      settings: settings(),
      fetchImpl,
    });
    expect(response.ok).toBe(true);
    const payload = JSON.parse(requestBody ?? '{}') as {
      contents: Array<{ parts: Array<{ text: string }> }>;
    };
    const sentText = payload.contents[0]?.parts[0]?.text ?? '';
    // Lookup behavior is byte-identical without the new parameter:
    // only the first MAX_LOOKUP_LENGTH (500) chars reach Gemini.
    expect(sentText).toHaveLength(500);
    expect(sentText).toBe(`${'x'.repeat(400)}${'y'.repeat(100)}`);
  });

  it('honours an explicit maxLength above the lookup cap (#223 paragraph path)', async () => {
    let requestBody: string | undefined;
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      requestBody = init?.body as string;
      return new Response(JSON.stringify(geminiAudioPayload), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    const longText = `${'x'.repeat(400)}${'y'.repeat(400)}`;
    const response = await synthesizeMobileLookupTts(longText, {
      storage: storageWithKey('test-key'),
      settings: settings(),
      fetchImpl,
      maxLength: 1000,
    });
    expect(response.ok).toBe(true);
    const payload = JSON.parse(requestBody ?? '{}') as {
      contents: Array<{ parts: Array<{ text: string }> }>;
    };
    const sentText = payload.contents[0]?.parts[0]?.text ?? '';
    expect(sentText).toHaveLength(800);
    expect(sentText).toBe(longText);
  });

  it('maps any transport failure to failed', async () => {
    const response = await synthesizeMobileLookupTts('hello', {
      storage: storageWithKey('test-key'),
      settings: settings(),
      fetchImpl: vi.fn(async () => {
        throw new Error('network down');
      }),
    });
    expect(response).toEqual({ ok: false, reason: 'failed' });
  });
});

describe('synthesizeMobileLookupTts local Kitten priority', () => {
  const localOk = {
    synthesize: vi.fn(async () => ({
      ok: true as const,
      audioBase64: 'S0lUVEVO',
      mimeType: 'audio/wav' as const,
    })),
  };
  const localFailed = {
    synthesize: vi.fn(async () => ({
      ok: false as const,
      reason: 'failed' as const,
    })),
  };
  const localUnavailable = {
    synthesize: vi.fn(async () => ({
      ok: false as const,
      reason: 'unavailable' as const,
    })),
  };

  it('uses local Kitten with no key read and no network when AI TTS is off', async () => {
    const storage = storageWithKey('test-key');
    const fetchImpl = vi.fn(async () => new Response('{}'));
    const response = await synthesizeMobileLookupTts('hello', {
      storage,
      settings: settings({ aiTtsEnabled: false }),
      fetchImpl,
      localTts: localOk,
    });
    expect(response).toEqual({
      ok: true,
      audioBase64: 'S0lUVEVO',
      mimeType: 'audio/wav',
      engine: 'kitten',
    });
    expect(storage.getAiKey).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(localOk.synthesize).toHaveBeenCalledWith('hello', {
      voice: 'Eleanor',
    });
  });

  it('passes the stored Kitten voice to the local engine', async () => {
    const local = {
      synthesize: vi.fn(async () => ({
        ok: true as const,
        audioBase64: 'S0lUVEVO',
        mimeType: 'audio/wav' as const,
      })),
    };
    await synthesizeMobileLookupTts('hello', {
      storage: storageWithKey('test-key'),
      settings: settings({
        aiTtsEnabled: false,
        kittenTtsVoice: 'Serena',
      }),
      fetchImpl: vi.fn(async () => new Response('{}')),
      localTts: local,
    });
    expect(local.synthesize).toHaveBeenCalledWith('hello', {
      voice: 'Serena',
    });
  });

  it('keeps Gemini first and does not touch Kitten when Gemini succeeds', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify(geminiAudioPayload), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const local = { synthesize: vi.fn(localOk.synthesize) };
    const response = await synthesizeMobileLookupTts('hello', {
      storage: storageWithKey('test-key'),
      settings: settings(),
      fetchImpl,
      localTts: local,
    });
    expect(response.ok).toBe(true);
    expect(local.synthesize).not.toHaveBeenCalled();
  });

  it('falls back to Kitten with the Gemini hint when key is missing or Gemini fails', async () => {
    const missing = await synthesizeMobileLookupTts('hello', {
      storage: storageWithKey(null),
      settings: settings(),
      fetchImpl: vi.fn(async () => new Response('{}')),
      localTts: localOk,
    });
    expect(missing).toMatchObject({ ok: true, engine: 'kitten' });
    if (missing.ok) expect(missing.hint).toContain('Chưa có key Google');

    const failed = await synthesizeMobileLookupTts('hello', {
      storage: storageWithKey('test-key'),
      settings: settings(),
      fetchImpl: vi.fn(async () => {
        throw new Error('network');
      }),
      localTts: localOk,
    });
    expect(failed).toMatchObject({ ok: true, engine: 'kitten' });
    if (failed.ok) expect(failed.hint).toContain('Google TTS không phản hồi');
  });

  it('reports local-failed when Kitten fails, and preserves prior reasons otherwise', async () => {
    await expect(
      synthesizeMobileLookupTts('hello', {
        storage: storageWithKey('test-key'),
        settings: settings({ aiTtsEnabled: false }),
        fetchImpl: vi.fn(async () => new Response('{}')),
        localTts: localFailed,
      }),
    ).resolves.toEqual({ ok: false, reason: 'local-failed' });

    await expect(
      synthesizeMobileLookupTts('hello', {
        storage: storageWithKey('test-key'),
        settings: settings({ aiTtsEnabled: false }),
        fetchImpl: vi.fn(async () => new Response('{}')),
        localTts: localUnavailable,
      }),
    ).resolves.toEqual({ ok: false, reason: 'disabled' });

    await expect(
      synthesizeMobileLookupTts('hello', {
        storage: storageWithKey(null),
        settings: settings(),
        fetchImpl: vi.fn(async () => new Response('{}')),
        localTts: localUnavailable,
      }),
    ).resolves.toEqual({ ok: false, reason: 'not-configured' });
  });
});

function speakDeps(overrides: Partial<Parameters<typeof playLookupPronunciation>[1]> = {}) {
  return {
    requestTts: vi.fn(
      async (): Promise<LookupTtsResponse> => ({
        ok: true,
        audioBase64: 'AAECAwQ=',
        mimeType: 'audio/wav',
      }),
    ),
    unlockAudio: vi.fn(() => ({} as AudioContext)),
    playGemini: vi.fn(async () => ({ stop: vi.fn() })),
    speakOnDevice: vi.fn(async () => undefined),
    isStale: vi.fn(() => false),
    onGeminiSource: vi.fn(),
    ...overrides,
  };
}

describe('playLookupPronunciation', () => {
  it('plays Gemini audio without touching the OS voice', async () => {
    const deps = speakDeps();
    const outcome = await playLookupPronunciation('hello', deps);
    expect(outcome).toEqual({ via: 'gemini', hint: null });
    expect(deps.playGemini).toHaveBeenCalledTimes(1);
    expect(deps.speakOnDevice).not.toHaveBeenCalled();
    expect(deps.onGeminiSource).toHaveBeenCalledTimes(1);
  });

  it('disabled Gemini falls back to the OS voice quietly', async () => {
    const deps = speakDeps({
      requestTts: vi.fn(
        async (): Promise<LookupTtsResponse> => ({
          ok: false,
          reason: 'disabled',
        }),
      ),
    });
    const outcome = await playLookupPronunciation('hello', deps);
    expect(outcome.via).toBe('device');
    expect(outcome.hint).toBeNull();
    expect(deps.speakOnDevice).toHaveBeenCalledWith('hello');
  });

  it('not-configured falls back with its short hint', async () => {
    const deps = speakDeps({
      requestTts: vi.fn(
        async (): Promise<LookupTtsResponse> => ({
          ok: false,
          reason: 'not-configured',
        }),
      ),
    });
    const outcome = await playLookupPronunciation('hello', deps);
    expect(outcome.via).toBe('device');
    expect(outcome.hint).toContain('giọng trên máy');
  });

  it('Gemini decode failure falls back to the OS voice as failed', async () => {
    const deps = speakDeps({
      playGemini: vi.fn(async () => {
        throw new Error('decode');
      }),
    });
    const outcome = await playLookupPronunciation('hello', deps);
    expect(outcome.via).toBe('device');
    expect(outcome.hint).toContain('Google TTS không phản hồi');
  });

  it('reports failed when the OS voice also refuses', async () => {
    const deps = speakDeps({
      requestTts: vi.fn(
        async (): Promise<LookupTtsResponse> => ({
          ok: false,
          reason: 'failed',
        }),
      ),
      speakOnDevice: vi.fn(async () => {
        throw new Error('no voice');
      }),
    });
    const outcome = await playLookupPronunciation('hello', deps);
    expect(outcome.via).toBe('failed');
    expect(outcome.hint).toContain('Google TTS không phản hồi');
  });

  it('plays local Kitten audio with its hint and reports the kitten engine', async () => {
    const deps = speakDeps({
      requestTts: vi.fn(
        async (): Promise<LookupTtsResponse> => ({
          ok: true,
          audioBase64: 'S0lUVEVO',
          mimeType: 'audio/wav',
          engine: 'kitten',
          hint: 'Google TTS không phản hồi — đang dùng giọng trên máy.',
        }),
      ),
    });
    const outcome = await playLookupPronunciation('hello', deps);
    expect(outcome).toEqual({
      via: 'kitten',
      hint: 'Google TTS không phản hồi — đang dùng giọng trên máy.',
    });
    expect(deps.playGemini).toHaveBeenCalledWith(expect.anything(), 'S0lUVEVO');
    expect(deps.speakOnDevice).not.toHaveBeenCalled();
  });

  it('a Kitten decode failure falls back to the OS voice with the Kitten hint', async () => {
    const deps = speakDeps({
      requestTts: vi.fn(
        async (): Promise<LookupTtsResponse> => ({
          ok: true,
          audioBase64: 'S0lUVEVO',
          mimeType: 'audio/wav',
          engine: 'kitten',
        }),
      ),
      playGemini: vi.fn(async () => {
        throw new Error('decode');
      }),
    });
    const outcome = await playLookupPronunciation('hello', deps);
    expect(outcome.via).toBe('device');
    expect(outcome.hint).toContain('Kitten TTS không phản hồi');
  });

  it('a superseded press never sounds', async () => {
    const deps = speakDeps({ isStale: vi.fn(() => true) });
    const outcome = await playLookupPronunciation('hello', deps);
    expect(outcome.via).toBe('failed');
    expect(deps.playGemini).not.toHaveBeenCalled();
    expect(deps.speakOnDevice).not.toHaveBeenCalled();
  });

  it('a press superseded during decode stops the started source', async () => {
    const stop = vi.fn();
    const deps = speakDeps({
      // Fresh after the request, stale once playback has started.
      isStale: vi.fn().mockReturnValueOnce(false).mockReturnValue(true),
      playGemini: vi.fn(async () => ({ stop })),
    });
    const outcome = await playLookupPronunciation('hello', deps);
    expect(outcome.via).toBe('failed');
    expect(stop).toHaveBeenCalledTimes(1);
    expect(deps.speakOnDevice).not.toHaveBeenCalled();
  });
});
